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
  pass        text not null default 'General', -- nombre del pase (ver event_passes)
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
-- Hora del evento (hora de Colombia). Opcionales: un evento sin hora se muestra solo con su fecha.
-- end_time puede ser menor que start_time: el evento termina pasada la medianoche.
-- Van aquí, antes de event_accepts_entries: una función "language sql" se valida al crearla.
alter table public.events add column if not exists start_time time;
alter table public.events add column if not exists end_time time;
-- Copia del correo de auth.users, para que el admin lo vea en Gestión de usuarios sin la clave de servicio.
alter table public.profiles add column if not exists email text;
-- Las cuentas no se borran: se desactivan. Así sus boletos y lecturas en puerta siguen ligados a la
-- persona (borrar dejaría owner_id / staff_id en null y el historial "vacío").
alter table public.profiles add column if not exists active boolean not null default true;
alter table public.profiles add column if not exists deactivated_at timestamptz;
-- Idioma de los correos de la cuenta (confirmaciones, recordatorios, avisos). Se toma del idioma
-- en que se registró y se cambia desde Mi perfil. Las páginas usan el idioma de la URL, no este.
alter table public.profiles add column if not exists locale text not null default 'es';
alter table public.profiles drop constraint if exists profiles_locale_check;
alter table public.profiles add constraint profiles_locale_check check (locale in ('es', 'en'));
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
  -- locale: idioma en que se registró (lo envía signUp); cualquier otro valor cae al español.
  insert into public.profiles (id, full_name, email, locale)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.email,
    case when new.raw_user_meta_data ->> 'locale' = 'en' then 'en' else 'es' end
  )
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

-- profiles.email es solo una copia de auth.users: nadie la edita por la API (ni el dueño ni el admin).
-- Importa porque los correos de boletos se envían a esta dirección; si fuera editable, cualquiera
-- podría usar el SMTP de la app para mandar correos a terceros.
create or replace function public.pin_profile_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.email := (select u.email from auth.users u where u.id = new.id);
  return new;
end $$;

drop trigger if exists before_profile_email_update on public.profiles;
create trigger before_profile_email_update
  before update of email on public.profiles
  for each row execute function public.pin_profile_email();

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

-- Cuándo termina un evento (hora de Colombia), en esta fórmula que se repite abajo:
--   (ends_on + 1) + case when end_time < start_time then end_time else time '00:00' end
-- Es decir, al acabar su último día o, si termina pasada la medianoche (hora de cierre menor que la
-- de inicio), a la hora de cierre del día siguiente: una fiesta de 8 p. m. a 2 a. m. termina a las 2:00.
-- Sin hora de inicio o de cierre, la comparación da null y cuenta el fin del día.
-- Misma regla que eventEndsAt en lib/services/ticketRules.ts.

-- Si ahora se admiten ingresos al evento: desde su primer día hasta que termina (hora de Colombia), o
-- marcado "en curso" por el admin; nunca si ya finalizó. Limita lo que el staff puede ver y validar
-- (mismas reglas que entryClosedReason en lib/services/ticketRules.ts).
create or replace function public.event_accepts_entries(p_event_id uuid) returns boolean
language sql stable set search_path = public as $$
  select coalesce((
    select e.status = 'live'
        or (e.status <> 'done'
            and (now() at time zone 'America/Bogota')::date >= e.starts_on
            and (now() at time zone 'America/Bogota')
                < (e.ends_on + 1) + case when e.end_time < e.start_time then e.end_time else time '00:00' end)
      from public.events e where e.id = p_event_id
  ), false)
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

-- profiles: cada quien ve el suyo; solo el admin ve todos (correo y documento son datos personales:
-- el staff no los necesita para validar). Nadie puede cambiarse el rol.
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or app_role() = 'admin');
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

-- tickets: el dueño ve los suyos; el admin ve todos; el staff solo los de eventos que hoy admiten
-- ingresos (los necesita para validar en puerta) y solo en esos puede actualizar el estado.
create policy tickets_select on public.tickets for select
  using ((owner_id = auth.uid() and app_role() is not null)
         or app_role() = 'admin'
         or (app_role() = 'staff' and event_accepts_entries(event_id)));
create policy tickets_staff_update on public.tickets for update
  using (app_role() = 'staff' and event_accepts_entries(event_id))
  with check (app_role() = 'staff' and event_accepts_entries(event_id));
create policy tickets_admin on public.tickets for all
  using (app_role() = 'admin') with check (app_role() = 'admin');

-- La política de arriba deja al staff actualizar filas de tickets, pero RLS no limita columnas:
-- con su sesión podría llamar a la API y cambiar el dueño, el documento o devolver un boleto
-- "Ingresado" a "Confirmado" (reingreso). Este trigger solo le permite el paso Confirmado → Ingresado,
-- y solo mientras el evento admite ingresos: del primer al último día (hora de Colombia) o marcado
-- "en curso". Así un boleto no se "quema" en la puerta de un evento futuro (mismas reglas que
-- entryClosedReason en lib/services/tickets.ts).
-- El admin y las conexiones sin sesión (SQL Editor, service role) no se restringen.
create or replace function public.guard_staff_ticket_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is null or app_role() = 'admin' then
    return new;
  end if;
  -- Las funciones seguras de la base (cancel_my_ticket, transfer_my_ticket) corren como su dueño y
  -- comprueban sus propias reglas: este trigger solo limita lo que llega directo por la API.
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if old.status <> 'Confirmado' or new.status <> 'Ingresado'
     or (to_jsonb(new) - 'status') is distinct from (to_jsonb(old) - 'status') then
    raise exception 'El staff solo puede marcar como ingresado un boleto confirmado.'
      using errcode = 'insufficient_privilege';
  end if;
  if not event_accepts_entries(old.event_id) then
    raise exception 'Hoy no se admiten ingresos a este evento.' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists before_ticket_staff_update on public.tickets;
create trigger before_ticket_staff_update
  before update on public.tickets
  for each row execute function public.guard_staff_ticket_update();

-- access_logs: el admin ve todo; el staff, las lecturas de los eventos que hoy admiten ingresos.
-- Una lectura nueva va a nombre de quien la hace, en una puerta del mismo evento, con un boleto
-- de ese evento (o ninguno, si fue inválida), y el staff solo registra en eventos abiertos.
create policy logs_select on public.access_logs for select
  using (app_role() = 'admin' or (app_role() = 'staff' and event_accepts_entries(event_id)));
create policy logs_insert on public.access_logs for insert
  with check (
    staff_id = auth.uid()
    and (app_role() = 'admin' or (app_role() = 'staff' and event_accepts_entries(event_id)))
    and exists (select 1 from public.gates g where g.id = gate_id and g.event_id = access_logs.event_id)
    and (ticket_id is null or exists (select 1 from public.tickets t where t.id = ticket_id and t.event_id = access_logs.event_id))
    and (result = 'invalid' or ticket_id is not null)
  );

-- La hora de una lectura la pone la base, salvo la de una lectura hecha sin conexión que se sincroniza
-- después (escáner del staff en modo offline): esa conserva su hora si es de las últimas 12 horas.
-- Nunca una hora futura ni más antigua: así no se pueden fechar lecturas para alterar los reportes.
-- Sin sesión (SQL Editor, seed) se respeta la indicada.
create or replace function public.stamp_access_log() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null
     and (new.scanned_at is null or new.scanned_at > now() or new.scanned_at < now() - interval '12 hours') then
    new.scanned_at := now();
  end if;
  return new;
end $$;

drop trigger if exists before_access_log_insert on public.access_logs;
create trigger before_access_log_insert
  before insert on public.access_logs
  for each row execute function public.stamp_access_log();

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

-- Hash (SHA-256) de la IP de quien envía, calculado por el servidor de la app; nunca la IP en claro.
alter table public.contact_messages add column if not exists ip_hash text;
alter table public.contact_messages drop constraint if exists contact_messages_ip_hash_len;
alter table public.contact_messages add constraint contact_messages_ip_hash_len check (char_length(ip_hash) <= 64);

-- Límite de envíos. Va en la base porque la clave publicable permite insertar directo por la API,
-- sin pasar por la app: por IP, correo y cuenta (la IP solo la pone la app, así que además hay
-- un tope global por hora que acota cualquier abuso).
create or replace function public.limit_contact_messages() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  since constant timestamptz := now() - interval '1 hour';
begin
  -- Un envío a la vez: así dos mensajes simultáneos no se saltan el conteo.
  perform pg_advisory_xact_lock(hashtext('public.contact_messages'));

  if (select count(*) from public.contact_messages where created_at > since) >= 200 then
    raise exception 'Estamos recibiendo muchos mensajes. Intenta de nuevo en unos minutos.' using errcode = 'P0001';
  end if;
  if new.ip_hash is not null
     and (select count(*) from public.contact_messages where created_at > since and ip_hash = new.ip_hash) >= 5 then
    raise exception 'Has enviado varios mensajes seguidos. Intenta de nuevo en una hora.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.contact_messages where created_at > since and email = new.email) >= 3 then
    raise exception 'Ya recibimos varios mensajes de este correo. Te responderemos pronto.' using errcode = 'P0001';
  end if;
  if new.user_id is not null
     and (select count(*) from public.contact_messages where created_at > since and user_id = new.user_id) >= 5 then
    raise exception 'Has enviado varios mensajes seguidos. Intenta de nuevo en una hora.' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists before_contact_message_insert on public.contact_messages;
create trigger before_contact_message_insert
  before insert on public.contact_messages
  for each row execute function public.limit_contact_messages();
create policy contact_admin_update on public.contact_messages for update
  using (app_role() = 'admin') with check (app_role() = 'admin');

-- ---------- Venta de boletos al público ----------
-- Ficha pública del evento y reglas de venta.
alter table public.events add column if not exists description text;
alter table public.events add column if not exists max_per_user integer not null default 4;
alter table public.events add column if not exists user_cancellable boolean not null default true;
alter table public.events drop constraint if exists events_description_len;
alter table public.events add constraint events_description_len check (char_length(description) <= 4000);
alter table public.events drop constraint if exists events_max_per_user_range;
alter table public.events add constraint events_max_per_user_range check (max_per_user between 1 and 20);

-- Pases a la venta de cada evento: si un pase no tiene fila, no se vende al público.
-- Precio en pesos colombianos (0 = gratis). Sin pasarela de pago: se paga en taquilla.
create table if not exists public.event_passes (
  event_id uuid not null references public.events (id) on delete cascade,
  pass     text not null,
  price    integer not null check (price between 0 and 100000000),
  zone     text not null check (char_length(zone) between 1 and 80),
  primary key (event_id, pass)
);

alter table public.event_passes enable row level security;
drop policy if exists event_passes_select on public.event_passes;
drop policy if exists event_passes_admin on public.event_passes;
create policy event_passes_select on public.event_passes for select using (true);
create policy event_passes_admin on public.event_passes for all
  using (app_role() = 'admin') with check (app_role() = 'admin');

-- Pases definidos por cada evento (antes era un enum fijo de 4 pases). El nombre es texto libre;
-- los boletos guardan el nombre del pase con el que se emitieron.
do $$ begin
  if (select data_type from information_schema.columns
       where table_schema = 'public' and table_name = 'event_passes' and column_name = 'pass') = 'USER-DEFINED' then
    alter table public.event_passes alter column pass type text using pass::text;
  end if;
  if (select data_type from information_schema.columns
       where table_schema = 'public' and table_name = 'tickets' and column_name = 'pass') = 'USER-DEFINED' then
    alter table public.tickets alter column pass drop default;
    alter table public.tickets alter column pass type text using pass::text;
    alter table public.tickets alter column pass set default 'General';
  end if;
end $$;
alter table public.event_passes drop constraint if exists event_passes_pass_len;
alter table public.event_passes add constraint event_passes_pass_len check (char_length(btrim(pass)) between 1 and 40);
alter table public.tickets drop constraint if exists tickets_pass_len;
alter table public.tickets add constraint tickets_pass_len check (char_length(pass) between 1 and 40);
-- Aforo propio del pase (null = sin tope aparte del aforo del evento) y orden en la ficha.
alter table public.event_passes add column if not exists capacity integer;
alter table public.event_passes drop constraint if exists event_passes_capacity_positive;
alter table public.event_passes add constraint event_passes_capacity_positive check (capacity is null or capacity > 0);
alter table public.event_passes add column if not exists position smallint not null default 0;

-- Boletos vigentes por pase, para mostrar cuántos quedan de cada uno (solo conteos, como event_stats).
drop view if exists public.event_pass_stats;
create view public.event_pass_stats with (security_invoker = false) as
select event_id, pass, count(*) filter (where status <> 'Cancelado') as reserved
from public.tickets
group by event_id, pass;

grant select on public.event_pass_stats to anon, authenticated;

-- Precio del pase al momento de reservar (null en los boletos emitidos por el admin).
alter table public.tickets add column if not exists price integer;

-- Cuándo se envió el correo de recordatorio del día anterior (app/api/cron/recordatorios).
alter table public.tickets add column if not exists reminder_sent_at timestamptz;

-- Aforo garantizado por la base: el evento se bloquea mientras se cuenta, así dos reservas
-- simultáneas (del público o del admin) no pueden pasarse del aforo. Aplica al emitir un boleto
-- y al reactivar uno cancelado.
create or replace function public.enforce_event_capacity() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_capacity integer;
  v_reserved integer;
  v_pass_cap integer;
begin
  if new.status = 'Cancelado' then return new; end if;
  if tg_op = 'UPDATE' and old.status <> 'Cancelado' then return new; end if;

  select capacity into v_capacity from public.events where id = new.event_id for update;
  select count(*) into v_reserved from public.tickets
   where event_id = new.event_id and status <> 'Cancelado' and id <> new.id;
  if v_reserved >= v_capacity then
    raise exception 'El evento alcanzó su aforo máximo.' using errcode = 'P0001';
  end if;

  -- Aforo del pase, si tiene uno (el evento ya está bloqueado: el conteo no se cruza con otra reserva).
  select capacity into v_pass_cap from public.event_passes where event_id = new.event_id and pass = new.pass;
  if v_pass_cap is not null then
    select count(*) into v_reserved from public.tickets
     where event_id = new.event_id and pass = new.pass and status <> 'Cancelado' and id <> new.id;
    if v_reserved >= v_pass_cap then
      raise exception 'Se agotaron los boletos %.', new.pass using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists before_ticket_capacity on public.tickets;
create trigger before_ticket_capacity
  before insert or update of status on public.tickets
  for each row execute function public.enforce_event_capacity();

-- El aforo del evento no puede quedar por debajo de los boletos vigentes: si ya hay 500 emitidos,
-- bajarlo a 300 dejaría el evento "sobrevendido". La fila del evento ya está bloqueada por el propio
-- UPDATE, así que una reserva simultánea espera a que termine y cuenta con el aforo nuevo.
create or replace function public.guard_event_capacity() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_reserved integer;
begin
  select count(*) into v_reserved from public.tickets where event_id = new.id and status <> 'Cancelado';
  if new.capacity < v_reserved then
    raise exception 'El aforo no puede ser menor que los boletos ya emitidos (%).', v_reserved using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists before_event_capacity on public.events;
create trigger before_event_capacity
  before update of capacity on public.events
  for each row when (new.capacity < old.capacity)
  execute function public.guard_event_capacity();

-- Lo mismo para el aforo propio de un pase (al crearlo o al cambiarlo). Bloquea el evento, como
-- enforce_event_capacity, para que el conteo no se cruce con una reserva de ese pase.
create or replace function public.guard_pass_capacity() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_reserved integer;
begin
  perform 1 from public.events where id = new.event_id for update;
  select count(*) into v_reserved from public.tickets
   where event_id = new.event_id and pass = new.pass and status <> 'Cancelado';
  if new.capacity < v_reserved then
    raise exception 'El aforo de % no puede ser menor que sus boletos ya emitidos (%).', new.pass, v_reserved using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists before_pass_capacity on public.event_passes;
create trigger before_pass_capacity
  before insert or update of capacity, pass on public.event_passes
  for each row when (new.capacity is not null)
  execute function public.guard_pass_capacity();

-- Código de boleto difícil de adivinar: "TKT-" + 10 caracteres (sin 0/O/1/I), ~50 bits de azar.
create or replace function public.new_ticket_code() returns text
language plpgsql volatile set search_path = public, extensions as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea := gen_random_bytes(10);
  v_code  text := 'TKT-';
begin
  for i in 0..9 loop
    v_code := v_code || substr(alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
  end loop;
  return v_code;
end $$;

-- ---------- Límite de intentos que revelan datos de otras personas ----------
-- Dos respuestas dicen algo de terceros: "ese documento ya tiene boleto para el evento" (reserva) y
-- "no hay cuenta con ese correo" (transferencia). Sin límite, una cuenta podría probar listas de cédulas
-- o de correos. Cada respuesta así suma un intento; con 5 en la última hora la operación se
-- rechaza. Las funciones que registran un intento lo hacen SIN lanzar error (devuelven un resultado
-- vacío): un error desharía la transacción, y con ella el registro del intento.
create table if not exists public.abuse_strikes (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('doc_taken', 'email_unknown')),
  created_at timestamptz not null default now()
);
create index if not exists abuse_strikes_user_idx on public.abuse_strikes (user_id, kind, created_at desc);
-- Sin políticas: nadie la lee ni la escribe por la API; solo las funciones de abajo (security definer).
alter table public.abuse_strikes enable row level security;
revoke all on public.abuse_strikes from anon, authenticated;

-- true si quien está en sesión ya sumó 5 intentos de estos tipos en la última hora.
drop function if exists public.strikes_exhausted(text);
create or replace function public.strikes_exhausted(p_kinds text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select count(*) >= 5 from public.abuse_strikes
   where user_id = auth.uid() and kind = any(p_kinds) and created_at > now() - interval '1 hour'
$$;

-- Registra un intento de quien está en sesión (y borra los suyos de más de un día).
create or replace function public.add_strike(p_kind text) returns void
language sql security definer set search_path = public as $$
  delete from public.abuse_strikes where user_id = auth.uid() and created_at < now() - interval '1 day';
  insert into public.abuse_strikes (user_id, kind) values (auth.uid(), p_kind);
$$;

revoke execute on function public.strikes_exhausted(text[]) from public, anon, authenticated;
revoke execute on function public.add_strike(text) from public, anon, authenticated;

-- Reserva del público: uno o varios boletos a nombre de quien está en sesión.
-- p_holders: [{ "name": "...", "doc": "...", "adult": true }, …]. Devuelve los códigos emitidos.
-- Todas las reglas se comprueban aquí (no en el cliente) y en una sola transacción.
-- Si algún documento ya tiene un boleto vigente para el evento devuelve un arreglo VACÍO (sin emitir
-- nada) en vez de un error, para que el intento quede contado (ver abuse_strikes).
-- La versión anterior recibía el enum pass_type; con pases libres recibe texto.
drop function if exists public.reserve_tickets(uuid, pass_type, jsonb);
create or replace function public.reserve_tickets(p_event_id uuid, p_pass text, p_holders jsonb)
returns text[]
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid   uuid := auth.uid();
  v_event public.events%rowtype;
  v_ticket_pass public.event_passes%rowtype;
  v_qty   integer;
  v_mine  integer;
  v_codes text[] := '{}';
  v_code  text;
  v_name  text;
  v_doc   text;
  v_docs  text[] := '{}'; -- documentos de la reserva, sin puntos ni guiones
  h       jsonb;
begin
  if v_uid is null or app_role() is null then
    raise exception 'Inicia sesión para reservar.' using errcode = 'P0001';
  end if;
  if strikes_exhausted(array['doc_taken']) then
    raise exception 'Hiciste varios intentos con documentos que ya tienen boleto. Intenta de nuevo en una hora.'
      using errcode = 'P0001';
  end if;

  -- Bloquea el evento: las reservas de un mismo evento se atienden una a la vez.
  select * into v_event from public.events where id = p_event_id for update;
  if not found then raise exception 'El evento no existe.' using errcode = 'P0001'; end if;
  -- Ya terminó (ver la fórmula junto a event_accepts_entries).
  if v_event.status not in ('selling', 'live')
     or (now() at time zone 'America/Bogota')
        -- El CASE va entre paréntesis: dentro de un IF, PL/pgSQL corta la condición en el primer THEN.
        >= (v_event.ends_on + 1) + (case when v_event.end_time < v_event.start_time then v_event.end_time else time '00:00' end) then
    raise exception 'Este evento no tiene boletos a la venta.' using errcode = 'P0001';
  end if;
  if v_event.validation_paused then
    raise exception 'La venta de este evento está pausada en este momento.' using errcode = 'P0001';
  end if;

  select * into v_ticket_pass from public.event_passes where event_id = p_event_id and pass = p_pass;
  if not found then raise exception 'Ese tipo de pase no está a la venta.' using errcode = 'P0001'; end if;

  if jsonb_typeof(p_holders) <> 'array' then raise exception 'Solicitud inválida.' using errcode = 'P0001'; end if;
  v_qty := jsonb_array_length(p_holders);
  if v_qty < 1 then raise exception 'Elige al menos un boleto.' using errcode = 'P0001'; end if;

  select count(*) into v_mine from public.tickets
   where event_id = p_event_id and owner_id = v_uid and status <> 'Cancelado';
  if v_mine + v_qty > v_event.max_per_user then
    raise exception 'Puedes tener máximo % boleto(s) para este evento (ya tienes %).', v_event.max_per_user, v_mine
      using errcode = 'P0001';
  end if;

  -- 1) Todos los titulares, antes de emitir nada.
  for h in select * from jsonb_array_elements(p_holders) loop
    v_name := btrim(coalesce(h ->> 'name', ''));
    v_doc  := upper(btrim(coalesce(h ->> 'doc', '')));
    if char_length(v_name) not between 1 and 120 then
      raise exception 'Escribe el nombre de cada titular.' using errcode = 'P0001';
    end if;
    if v_doc !~ '^[0-9A-Z.\-]{5,20}$' then
      raise exception 'Documento inválido: %', v_doc using errcode = 'P0001';
    end if;
    -- Se compara sin puntos ni guiones: "1.020.304" y "1020304" son el mismo documento.
    if regexp_replace(v_doc, '[.\-]', '', 'g') = any(v_docs) then
      raise exception 'El documento % está repetido en esta reserva (un boleto por persona).', v_doc using errcode = 'P0001';
    end if;
    v_docs := v_docs || regexp_replace(v_doc, '[.\-]', '', 'g');
  end loop;

  -- 2) Un boleto vigente por persona y evento (los boletos son nominales): abrir varias cuentas no sirve
  --    para acaparar. Revela algo de un tercero, así que cuenta como intento y no lanza error.
  if exists (select 1 from public.tickets
              where event_id = p_event_id and status <> 'Cancelado'
                and regexp_replace(holder_doc, '[.\-]', '', 'g') = any(v_docs)) then
    perform add_strike('doc_taken');
    return '{}';
  end if;

  -- 3) Emisión.
  for h in select * from jsonb_array_elements(p_holders) loop
    v_name := btrim(coalesce(h ->> 'name', ''));
    v_doc  := upper(btrim(coalesce(h ->> 'doc', '')));

    -- El código es único: si justo se repite, se genera otro.
    for attempt in 1..5 loop
      v_code := public.new_ticket_code();
      begin
        insert into public.tickets (code, event_id, owner_id, holder_name, holder_doc, pass, zone, adult, price, qr_hash)
        values (v_code, p_event_id, v_uid, v_name, v_doc, p_pass, v_ticket_pass.zone,
                coalesce((h ->> 'adult')::boolean, true), v_ticket_pass.price,
                encode(digest(v_code, 'sha256'), 'hex'));
        exit;
      exception when unique_violation then
        if attempt = 5 then raise; end if;
      end;
    end loop;
    v_codes := v_codes || v_code;
  end loop;

  -- Ya consiguió boleto: sale de la lista de espera del evento.
  delete from public.waitlist where event_id = p_event_id and user_id = v_uid;
  return v_codes;
end $$;

-- Cancelación por el propio cliente: solo boletos sin usar, si el evento lo permite y antes del día del evento.
create or replace function public.cancel_my_ticket(p_code text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_ticket public.tickets%rowtype;
  v_event  public.events%rowtype;
begin
  if auth.uid() is null or app_role() is null then
    raise exception 'Inicia sesión para cancelar.' using errcode = 'P0001';
  end if;

  select * into v_ticket from public.tickets where code = p_code and owner_id = auth.uid() for update;
  if not found then raise exception 'No encontramos ese boleto en tu cuenta.' using errcode = 'P0001'; end if;
  select * into v_event from public.events where id = v_ticket.event_id;

  if v_ticket.status <> 'Confirmado' then
    raise exception 'Solo se puede cancelar un boleto sin usar.' using errcode = 'P0001';
  end if;
  if not v_event.user_cancellable then
    raise exception 'Este evento no admite cancelaciones.' using errcode = 'P0001';
  end if;
  if v_event.status in ('live', 'done') or v_event.starts_on <= (now() at time zone 'America/Bogota')::date then
    raise exception 'Ya no se puede cancelar: el evento comienza hoy o ya empezó.' using errcode = 'P0001';
  end if;

  update public.tickets set status = 'Cancelado' where id = v_ticket.id;
end $$;

-- ---------- Transferencia de boletos ----------
-- El dueño pasa un boleto sin usar a otra cuenta, con el nombre y documento de quien irá.
-- El boleto recibe un código nuevo: el QR anterior (capturas, PDF, correo) deja de valer.
-- Mismas ventanas que la cancelación: antes del día del evento. Devuelve el código nuevo, o NULL si no hay
-- ninguna cuenta activa con ese correo o si el documento ya tiene un boleto para el evento: los dos casos
-- revelan algo de un tercero, así que cuentan como intento (ver abuse_strikes), no lanzan error y no se
-- distinguen entre sí.
create or replace function public.transfer_my_ticket(p_code text, p_email text, p_name text, p_doc text)
returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_ticket public.tickets%rowtype;
  v_event  public.events%rowtype;
  v_to     public.profiles%rowtype;
  v_name   text := btrim(coalesce(p_name, ''));
  v_doc    text := upper(btrim(coalesce(p_doc, '')));
  v_code   text;
begin
  if auth.uid() is null or app_role() is null then
    raise exception 'Inicia sesión para transferir.' using errcode = 'P0001';
  end if;

  select * into v_ticket from public.tickets where code = p_code and owner_id = auth.uid() for update;
  if not found then raise exception 'No encontramos ese boleto en tu cuenta.' using errcode = 'P0001'; end if;
  -- Bloquea el evento, como la reserva: el conteo de boletos por cuenta no se cruza con otra operación.
  select * into v_event from public.events where id = v_ticket.event_id for update;

  if v_ticket.status <> 'Confirmado' then
    raise exception 'Solo se puede transferir un boleto sin usar.' using errcode = 'P0001';
  end if;
  if v_event.status in ('live', 'done') or v_event.starts_on <= (now() at time zone 'America/Bogota')::date then
    raise exception 'Ya no se puede transferir: el evento comienza hoy o ya empezó.' using errcode = 'P0001';
  end if;
  if char_length(v_name) not between 1 and 120 then
    raise exception 'Escribe el nombre de quien usará el boleto.' using errcode = 'P0001';
  end if;
  if v_doc !~ '^[0-9A-Z.\-]{5,20}$' then
    raise exception 'Documento inválido: %', v_doc using errcode = 'P0001';
  end if;
  if strikes_exhausted(array['doc_taken', 'email_unknown']) then
    raise exception 'Hiciste varios intentos fallidos de transferencia. Intenta de nuevo en una hora.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.tickets
              where event_id = v_event.id and status <> 'Cancelado' and id <> v_ticket.id
                and regexp_replace(holder_doc, '[.\-]', '', 'g') = regexp_replace(v_doc, '[.\-]', '', 'g')) then
    perform add_strike('doc_taken');
    return null;
  end if;
  select * into v_to from public.profiles where email = lower(btrim(p_email)) and active;
  if not found then
    perform add_strike('email_unknown');
    return null;
  end if;
  if v_to.id = auth.uid() then
    raise exception 'Ese boleto ya es tuyo: escribe el correo de otra persona.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.tickets
       where event_id = v_event.id and owner_id = v_to.id and status <> 'Cancelado') >= v_event.max_per_user then
    raise exception 'Esa cuenta ya tiene el máximo de boletos para este evento.' using errcode = 'P0001';
  end if;

  for attempt in 1..5 loop
    v_code := public.new_ticket_code();
    begin
      update public.tickets
         set code = v_code,
             qr_hash = encode(digest(v_code, 'sha256'), 'hex'),
             owner_id = v_to.id,
             holder_name = v_name,
             holder_doc = v_doc,
             reminder_sent_at = null
       where id = v_ticket.id;
      exit;
    exception when unique_violation then
      if attempt = 5 then raise; end if;
    end;
  end loop;

  -- Quien recibe el boleto ya no necesita la lista de espera de este evento.
  delete from public.waitlist where event_id = v_event.id and user_id = v_to.id;
  return v_code;
end $$;

-- ---------- Lista de espera ----------
-- Quien no alcanzó boleto se anota; cuando se cancela uno, la app avisa por correo a los siguientes
-- (app/mis-boletos y app/admin/asistentes → lib/mail/waitlist.ts). Avisar no reserva el lugar:
-- el primero que reserve se lo lleva.
create table if not exists public.waitlist (
  event_id    uuid not null references public.events (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  notified_at timestamptz,
  primary key (event_id, user_id)
);
create index if not exists waitlist_queue_idx on public.waitlist (event_id, notified_at, created_at);

alter table public.waitlist enable row level security;
drop policy if exists waitlist_select on public.waitlist;
drop policy if exists waitlist_insert on public.waitlist;
drop policy if exists waitlist_delete on public.waitlist;
-- Cada quien ve y gestiona su propio lugar en la lista; el admin ve todas.
create policy waitlist_select on public.waitlist for select
  using ((user_id = auth.uid() and app_role() is not null) or app_role() = 'admin');
-- Solo a su nombre, sin marcarse como avisado, y en un evento que aún no terminó.
create policy waitlist_insert on public.waitlist for insert
  with check (
    user_id = auth.uid() and app_role() is not null and notified_at is null
    and exists (select 1 from public.events e where e.id = event_id and e.status <> 'done')
  );
create policy waitlist_delete on public.waitlist for delete
  using (user_id = auth.uid() or app_role() = 'admin');

revoke execute on function public.new_ticket_code() from public, anon, authenticated;
revoke execute on function public.reserve_tickets(uuid, text, jsonb) from public, anon;
revoke execute on function public.cancel_my_ticket(text) from public, anon;
revoke execute on function public.transfer_my_ticket(text, text, text, text) from public, anon;
grant execute on function public.transfer_my_ticket(text, text, text, text) to authenticated;
grant execute on function public.reserve_tickets(uuid, text, jsonb) to authenticated;
grant execute on function public.cancel_my_ticket(text) to authenticated;

-- ---------- Imágenes de eventos ----------
-- Se guardan en Cloudinary (ver lib/cloudinary.ts); aquí solo queda la URL en events.image_url.
-- Limpieza del bucket de Supabase Storage que se usaba antes (los archivos se borran desde el panel).
drop policy if exists event_images_select on storage.objects;
drop policy if exists event_images_insert on storage.objects;
drop policy if exists event_images_update on storage.objects;
drop policy if exists event_images_delete on storage.objects;

-- ---------- Finalización automática de eventos ----------
-- Un evento que ya terminó (hora de Colombia; ver la fórmula junto a event_accepts_entries) pasa a 'done'.
-- Uno que termina pasada la medianoche se finaliza tras su hora de cierre, no a las 00:00.
-- Corre cada hora con pg_cron; el admin puede reactivarlo editándolo con fechas nuevas.
create or replace function public.finalize_past_events() returns integer
language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  update public.events
     set status = 'done'
   where status <> 'done'
     and (now() at time zone 'America/Bogota')
         >= (ends_on + 1) + case when end_time < start_time then end_time else time '00:00' end;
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

