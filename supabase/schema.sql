-- =========================================================
-- EventSmart — esquema de base de datos (Supabase / Postgres)
-- Ejecutar en: Supabase → SQL Editor. Es re-ejecutable.
-- =========================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- Tipos ----------
do $$ begin
  create type user_role     as enum ('admin', 'staff', 'user');
  create type event_status  as enum ('live', 'selling', 'upcoming', 'done');
  create type pass_type     as enum ('General', 'VIP Lounge', 'VIP Gold', 'Fast-Track / Palco');
  create type ticket_status as enum ('Confirmado', 'Ingresado', 'Cancelado');
  create type scan_result   as enum ('valid', 'used', 'invalid');
exception when duplicate_object then null; end $$;

-- ---------- Tablas ----------

-- Perfil de cada usuario de Supabase Auth (el rol vive aquí, no en el cliente).
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null,
  dni        text unique,
  role       user_role not null default 'user',
  created_at timestamptz not null default now()
);

create table if not exists public.events (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique,
  name       text not null,
  venue      text not null,
  city       text,
  genre      text,
  category   text,
  status     event_status not null default 'upcoming',
  starts_on  date not null,
  ends_on    date not null,
  capacity   integer not null check (capacity > 0),
  image_url  text, -- URL https de la imagen en Cloudinary (carpeta eventsmart/events)
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);

-- Puertas de acceso de cada evento.
create table if not exists public.gates (
  id       uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name     text not null,
  zone     text not null,
  terminal text,
  unique (event_id, name)
);

create table if not exists public.tickets (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  event_id    uuid not null references public.events (id) on delete cascade,
  owner_id    uuid references public.profiles (id) on delete restrict,
  holder_name text not null,
  holder_doc  text not null,
  pass        pass_type not null default 'General',
  zone        text not null,
  gate_id     uuid references public.gates (id) on delete set null,
  adult       boolean not null default true,
  status      ticket_status not null default 'Confirmado',
  qr_hash     text not null,
  issued_at   timestamptz not null default now()
);

-- Cada lectura de QR / ingreso manual en una puerta.
create table if not exists public.access_logs (
  id         bigint generated always as identity primary key,
  ticket_id  uuid references public.tickets (id) on delete set null,
  event_id   uuid not null references public.events (id) on delete cascade,
  gate_id    uuid references public.gates (id) on delete set null,
  staff_id   uuid references public.profiles (id) on delete restrict,
  input      text not null,
  method     text not null check (method in ('qr', 'manual')),
  result     scan_result not null,
  scanned_at timestamptz not null default now()
);

-- Columnas agregadas después de crear las tablas (para bases que ya existían).
alter table public.events add column if not exists image_url text;
-- Copia del correo de auth.users, para que el admin lo vea en Gestión de usuarios sin la clave de servicio.
alter table public.profiles add column if not exists email text;
-- Las cuentas no se borran: se desactivan. Así sus boletos y lecturas en puerta siguen ligados a la
-- persona (borrar dejaría owner_id / staff_id en null y el historial "vacío").
alter table public.profiles add column if not exists active boolean not null default true;
alter table public.profiles add column if not exists deactivated_at timestamptz;
update public.profiles p set email = u.email from auth.users u where u.id = p.id and p.email is distinct from u.email;

-- Un usuario con boletos o lecturas en puerta no se puede borrar (se desactiva; ver profiles.active).
-- restrict en vez de "set null": si alguien intenta borrarlo (p. ej. desde Authentication → Users),
-- la base rechaza el borrado completo en lugar de dejar el historial sin dueño.
alter table public.tickets drop constraint if exists tickets_owner_id_fkey;
alter table public.tickets add constraint tickets_owner_id_fkey
  foreign key (owner_id) references public.profiles (id) on delete restrict;
alter table public.access_logs drop constraint if exists access_logs_staff_id_fkey;
alter table public.access_logs add constraint access_logs_staff_id_fkey
  foreign key (staff_id) references public.profiles (id) on delete restrict;

create index if not exists logs_staff_idx on public.access_logs (staff_id);
create index if not exists tickets_event_idx   on public.tickets (event_id);
create index if not exists tickets_owner_idx   on public.tickets (owner_id);
create index if not exists logs_event_time_idx on public.access_logs (event_id, scanned_at desc);
create index if not exists logs_ticket_idx     on public.access_logs (ticket_id);

-- Aforo de cada evento (reservados = boletos no cancelados; ingresados = ya validados).
-- Sin security_invoker a propósito: solo expone conteos agregados (nunca filas de boletos),
-- así el aforo se puede mostrar aunque RLS oculte los boletos al visitante.
-- drop + create (y no "create or replace"): replace no cambia las opciones de una vista que ya existe.
drop view if exists public.event_stats;
create view public.event_stats with (security_invoker = false) as
select e.id as event_id,
       e.capacity,
       count(t.id) filter (where t.status <> 'Cancelado') as reserved,
       count(t.id) filter (where t.status = 'Ingresado')  as checked_in
from public.events e
left join public.tickets t on t.event_id = e.id
group by e.id;

grant select on public.event_stats to anon, authenticated;

-- Actividad de cada usuario para Gestión de usuarios: boletos vigentes y lecturas en puerta (staff).
-- Con security_invoker: respeta RLS, así que solo el admin (que ve todos los boletos y accesos) obtiene el total.
drop view if exists public.profile_stats;
create view public.profile_stats with (security_invoker = true) as
select p.id as profile_id,
       (select count(*) from public.tickets t where t.owner_id = p.id and t.status <> 'Cancelado') as tickets,
       (select count(*) from public.access_logs l where l.staff_id = p.id) as scans
from public.profiles p;

grant select on public.profile_stats to authenticated;

-- ---------- Perfil automático al registrarse ----------
-- El rol SIEMPRE es 'user': los metadatos del registro los controla el cliente.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)), new.email)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Si el usuario cambia su correo en Auth, se actualiza la copia del perfil.
create or replace function public.sync_profile_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end $$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.sync_profile_email();

-- Mismo bloqueo que las llaves foráneas, pero con un mensaje claro para quien intente el borrado.
-- Se dispara también cuando se borra el usuario de auth.users (el perfil cae en cascada).
create or replace function public.prevent_profile_delete() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  n_tickets integer;
  n_scans   integer;
begin
  select count(*) into n_tickets from public.tickets where owner_id = old.id;
  select count(*) into n_scans   from public.access_logs where staff_id = old.id;
  if n_tickets > 0 or n_scans > 0 then
    raise exception 'No se puede borrar a % (%): tiene % boleto(s) y % lectura(s) en puerta. Desactiva la cuenta en su lugar.',
      old.full_name, coalesce(old.email, old.id::text), n_tickets, n_scans
      using errcode = 'restrict_violation';
  end if;
  return old;
end $$;

drop trigger if exists before_profile_delete on public.profiles;
create trigger before_profile_delete
  before delete on public.profiles
  for each row execute function public.prevent_profile_delete();

-- ---------- Seguridad (RLS) ----------
-- Rol del usuario en sesión. security definer evita recursión de políticas sobre profiles.
-- Una cuenta desactivada no tiene rol: pierde todos los permisos de RLS que dependen de él.
create or replace function public.app_role() returns user_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and active
$$;

alter table public.profiles    enable row level security;
alter table public.events      enable row level security;
alter table public.gates       enable row level security;
alter table public.tickets     enable row level security;
alter table public.access_logs enable row level security;

drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_update on public.profiles;
drop policy if exists profiles_admin_update on public.profiles;
drop policy if exists events_select  on public.events;
drop policy if exists events_admin   on public.events;
drop policy if exists gates_select   on public.gates;
drop policy if exists gates_admin    on public.gates;
drop policy if exists tickets_select on public.tickets;
drop policy if exists tickets_staff_update on public.tickets;
drop policy if exists tickets_admin  on public.tickets;
drop policy if exists logs_select    on public.access_logs;
drop policy if exists logs_insert    on public.access_logs;

-- profiles: cada quien ve el suyo; staff/admin ven todos. Nadie puede cambiarse el rol.
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or app_role() in ('staff', 'admin'));
-- Nadie puede cambiarse el rol ni el estado de su cuenta; una cuenta desactivada no edita nada
-- (app_role() es null y la comparación falla).
create policy profiles_update on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid() and role = app_role() and active and deactivated_at is null);
-- El admin puede editar cualquier perfil (p. ej. asignar el rol staff). Que no se quite su
-- propio rol de admin lo controla la server action (app/admin/usuarios/actions.ts).
create policy profiles_admin_update on public.profiles for update
  using (app_role() = 'admin') with check (app_role() = 'admin');

-- events: el catálogo es público; solo admin escribe.
create policy events_select on public.events for select using (true);
create policy events_admin  on public.events for all
  using (app_role() = 'admin') with check (app_role() = 'admin');

create policy gates_select on public.gates for select to authenticated using (true);
create policy gates_admin  on public.gates for all
  using (app_role() = 'admin') with check (app_role() = 'admin');

-- tickets: el dueño ve los suyos; staff/admin ven todos; staff puede actualizar el estado.
create policy tickets_select on public.tickets for select
  using ((owner_id = auth.uid() and app_role() is not null) or app_role() in ('staff', 'admin'));
create policy tickets_staff_update on public.tickets for update
  using (app_role() in ('staff', 'admin')) with check (app_role() in ('staff', 'admin'));
create policy tickets_admin on public.tickets for all
  using (app_role() = 'admin') with check (app_role() = 'admin');

-- La política de arriba deja al staff actualizar filas de tickets, pero RLS no limita columnas:
-- con su sesión podría llamar a la API y cambiar el dueño, el documento o devolver un boleto
-- "Ingresado" a "Confirmado" (reingreso). Este trigger solo le permite el paso Confirmado → Ingresado.
-- El admin y las conexiones sin sesión (SQL Editor, service role) no se restringen.
create or replace function public.guard_staff_ticket_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is null or app_role() = 'admin' then
    return new;
  end if;
  if old.status <> 'Confirmado' or new.status <> 'Ingresado'
     or (to_jsonb(new) - 'status') is distinct from (to_jsonb(old) - 'status') then
    raise exception 'El staff solo puede marcar como ingresado un boleto confirmado.'
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;

drop trigger if exists before_ticket_staff_update on public.tickets;
create trigger before_ticket_staff_update
  before update on public.tickets
  for each row execute function public.guard_staff_ticket_update();

-- access_logs: solo staff/admin; el staff solo registra a su nombre.
create policy logs_select on public.access_logs for select
  using (app_role() in ('staff', 'admin'));
create policy logs_insert on public.access_logs for insert
  with check (app_role() in ('staff', 'admin') and staff_id = auth.uid());

-- ---------- Pausa de validación ----------
-- El admin puede detener todas las validaciones de un evento (p. ej. una emergencia en el recinto).
alter table public.events add column if not exists validation_paused boolean not null default false;

-- ---------- Incidencias reportadas por el staff ----------
create table if not exists public.incidents (
  id         bigint generated always as identity primary key,
  event_id   uuid not null references public.events (id) on delete cascade,
  gate_id    uuid references public.gates (id) on delete set null,
  staff_id   uuid not null references public.profiles (id) on delete restrict,
  type       text not null check (char_length(type) between 1 and 80),
  urgency    text not null check (urgency in ('Baja', 'Media', 'Alta', 'Crítica')),
  notes      text not null default '' check (char_length(notes) <= 1000),
  photos     text[] not null default '{}' check (cardinality(photos) <= 3), -- URLs de Cloudinary (eventsmart/incidents)
  resolved   boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists incidents_event_idx on public.incidents (event_id, created_at desc);

alter table public.incidents enable row level security;
drop policy if exists incidents_select on public.incidents;
drop policy if exists incidents_insert on public.incidents;
drop policy if exists incidents_admin_update on public.incidents;
create policy incidents_select on public.incidents for select
  using (app_role() in ('staff', 'admin'));
-- El staff solo reporta a su nombre y no puede marcarla como resuelta.
create policy incidents_insert on public.incidents for insert
  with check (app_role() in ('staff', 'admin') and staff_id = auth.uid() and not resolved);
create policy incidents_admin_update on public.incidents for update
  using (app_role() = 'admin') with check (app_role() = 'admin');

-- ---------- Mensajes del formulario de contacto ----------
create table if not exists public.contact_messages (
  id          bigint generated always as identity primary key,
  user_id     uuid references public.profiles (id) on delete set null,
  name        text not null check (char_length(name) between 1 and 120),
  email       text not null check (char_length(email) between 3 and 254),
  topic       text not null check (char_length(topic) between 1 and 80),
  ticket_code text check (char_length(ticket_code) <= 40),
  message     text not null check (char_length(message) between 1 and 4000),
  handled     boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists contact_messages_time_idx on public.contact_messages (created_at desc);

alter table public.contact_messages enable row level security;
drop policy if exists contact_insert on public.contact_messages;
drop policy if exists contact_admin_select on public.contact_messages;
drop policy if exists contact_admin_update on public.contact_messages;
-- Cualquiera puede escribir (también sin cuenta), pero no a nombre de otro usuario ni ya "atendido".
create policy contact_insert on public.contact_messages for insert to anon, authenticated
  with check ((user_id is null or user_id = auth.uid()) and not handled);
create policy contact_admin_select on public.contact_messages for select
  using (app_role() = 'admin');
create policy contact_admin_update on public.contact_messages for update
  using (app_role() = 'admin') with check (app_role() = 'admin');

-- ---------- Imágenes de eventos ----------
-- Se guardan en Cloudinary (ver lib/cloudinary.ts); aquí solo queda la URL en events.image_url.
-- Limpieza del bucket de Supabase Storage que se usaba antes (los archivos se borran desde el panel).
drop policy if exists event_images_select on storage.objects;
drop policy if exists event_images_insert on storage.objects;
drop policy if exists event_images_update on storage.objects;
drop policy if exists event_images_delete on storage.objects;

-- ---------- Finalización automática de eventos ----------
-- Un evento cuya fecha de cierre ya pasó (hora de Colombia) pasa a 'done'.
-- Corre cada hora con pg_cron; el admin puede reactivarlo editándolo con fechas nuevas.
create or replace function public.finalize_past_events() returns integer
language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  update public.events
     set status = 'done'
   where status <> 'done'
     and ends_on < (now() at time zone 'America/Bogota')::date;
  get diagnostics n = row_count;
  return n;
end $$;

-- Solo la ejecuta el programador de tareas (y el admin desde el SQL Editor), no los clientes de la API.
revoke execute on function public.finalize_past_events() from public, anon, authenticated;

create extension if not exists pg_cron;
-- Re-ejecutable: cron.schedule con el mismo nombre reemplaza la tarea existente.
select cron.schedule('finalize-past-events', '5 * * * *', 'select public.finalize_past_events()');

-- Pone al día los eventos que ya vencieron al aplicar este script.
select public.finalize_past_events();

