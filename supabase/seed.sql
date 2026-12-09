-- =========================================================
-- EventSmart — datos de prueba
-- Ejecutar DESPUÉS de schema.sql, en Supabase → SQL Editor.
-- Es re-ejecutable (no duplica datos).
--
-- Usuarios de prueba (contraseña de todos: EventSmart2026!)
--   admin   admin@eventsmart.test      → /admin
--   staff   staff1@eventsmart.test     → /staff
--   staff   staff2@eventsmart.test     → /staff
--   user    cliente1@eventsmart.test   → /mis-boletos   (cliente1..cliente5)
-- =========================================================

-- ---------- Usuarios (auth + perfil con rol) ----------
create temp table seed_users on commit drop as
select * from (values
  ('00000000-0000-4000-a000-000000000001'::uuid, 'admin@eventsmart.test',    'Juan Mendoza',        '1010101010',  'admin'::user_role),
  ('00000000-0000-4000-a000-000000000002'::uuid, 'staff1@eventsmart.test',   'Carlos Ríos',         '1020202020',  'staff'::user_role),
  ('00000000-0000-4000-a000-000000000003'::uuid, 'staff2@eventsmart.test',   'Laura Mena',          '1030303030',  'staff'::user_role),
  ('00000000-0000-4000-a000-000000000011'::uuid, 'cliente1@eventsmart.test', 'Sofía Velázquez',     '4892104-K',   'user'::user_role),
  ('00000000-0000-4000-a000-000000000012'::uuid, 'cliente2@eventsmart.test', 'Martín Restrepo',     '72810403',    'user'::user_role),
  ('00000000-0000-4000-a000-000000000013'::uuid, 'cliente3@eventsmart.test', 'Camila Valenzuela',   '48992187',    'user'::user_role),
  ('00000000-0000-4000-a000-000000000014'::uuid, 'cliente4@eventsmart.test', 'Andrea Benítez',      '71209384',    'user'::user_role),
  ('00000000-0000-4000-a000-000000000015'::uuid, 'cliente5@eventsmart.test', 'Gabriel Soto',        '10482931',    'user'::user_role)
) as v(id, email, full_name, dni, role);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email,
       extensions.crypt('EventSmart2026!', extensions.gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}'::jsonb,
       jsonb_build_object('full_name', full_name),
       now(), now(), '', '', '', ''
from seed_users
on conflict (id) do nothing;

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), id, id::text,
       jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
       'email', now(), now(), now()
from seed_users u
where not exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'email');

-- El trigger ya creó cada perfil como 'user'; aquí se fijan nombre, documento y rol.
insert into public.profiles (id, full_name, dni, role)
select id, full_name, dni, role from seed_users
on conflict (id) do update set full_name = excluded.full_name, dni = excluded.dni, role = excluded.role;

-- ---------- Eventos ----------
insert into public.events (slug, name, venue, city, genre, category, status, starts_on, ends_on, capacity) values
  ('sunset-2026',      'Festival Sunset 2026',   'Explanada Arena Norte', 'Bogotá',   'Electrónica / Pop',     'electronica', 'live',     '2026-10-24', '2026-10-26', 2000),
  ('electrowave-2026', 'ElectroWave Stage 2026', 'Parque Bicentenario',   'Medellín', 'Synthwave / EDM',       'electronica', 'selling',  '2026-11-12', '2026-11-14', 5000),
  ('indie-sounds',     'Indie Sounds Weekend',   'Club Hípico Central',   'Bogotá',   'Indie Rock / Acústico', 'indie',       'upcoming', '2026-12-05', '2026-12-07', 1500),
  ('neon-summer-2025', 'Neon Summer Fest 2025',  'Costa Verde Park',      'Santa Marta', 'Urbano / Trap',      'urbano',      'done',     '2026-01-15', '2026-01-15', 3000)
on conflict (slug) do nothing;

-- ---------- Puertas (evento en vivo) ----------
insert into public.gates (event_id, name, zone, terminal)
select e.id, g.name, g.zone, g.terminal
from public.events e
cross join (values
  ('Puerta 1', 'Acceso General Norte', '#ES-01'),
  ('Puerta 2', 'Acceso General Sur',   '#ES-02'),
  ('Puerta 3', 'Acceso VIP / Prensa',  '#ES-03')
) as g(name, zone, terminal)
where e.slug = 'sunset-2026'
on conflict (event_id, name) do nothing;

-- ---------- Pases a la venta (precios en COP) y ficha pública ----------
insert into public.event_passes (event_id, pass, price, zone, capacity, position)
select e.id, p.pass, p.price, p.zone, p.capacity, p.position
from public.events e
cross join (values
  ('General',            180000, 'Acceso General', null::integer, 0),
  ('VIP Lounge',         420000, 'VIP Lounge',     null::integer, 1),
  ('VIP Gold',           650000, 'Platea Alta',    200,           2),
  ('Fast-Track / Palco', 950000, 'Palcos',         50,            3)
) as p(pass, price, zone, capacity, position)
where e.status <> 'done'
on conflict (event_id, pass) do nothing;

-- Hora de inicio y cierre de ejemplo (hora de Colombia).
update public.events set start_time = '16:00', end_time = '02:00' where start_time is null and status <> 'done';

update public.events
   set description = 'Una experiencia en vivo con artistas nacionales e internacionales, zonas de comida y '
                  || 'acceso rápido con boleto digital. Presenta tu QR en la puerta asignada.'
 where description is null and status <> 'done';

-- ---------- 100 boletos ----------
-- 1–70 Sunset · 71–85 ElectroWave · 86–93 Indie Sounds · 94–100 Neon Summer (finalizado).
-- Los boletos 1–25 pertenecen a los 5 clientes (5 cada uno); el resto son de asistentes sin cuenta.
-- El boleto 1 es TKT-99214 (Sofía Velázquez, VIP Gold), el mismo del diseño de "Mis Boletos".
insert into public.tickets (code, event_id, owner_id, holder_name, holder_doc, pass, zone, gate_id, adult, status, qr_hash, issued_at)
select
  'TKT-' || (99213 + n),
  e.id,
  c.id,
  coalesce(c.full_name, a.fn[1 + (n * 7) % 20] || ' ' || a.ln[1 + (n * 3) % 20]),
  coalesce(c.dni, (10000000 + n * 1234567)::text),
  p.pass,
  case p.pass
    when 'General'    then 'Acceso General Norte'
    when 'VIP Lounge' then 'VIP Lounge Norte'
    when 'VIP Gold'   then 'Platea Alta Norte'
    else 'Puerta A Palcos'
  end,
  g.id,
  n % 23 <> 0,
  case
    when e.status = 'done'        then 'Ingresado'::ticket_status
    when e.slug <> 'sunset-2026'  then 'Confirmado'::ticket_status
    when n % 17 = 0               then 'Cancelado'::ticket_status
    when n % 3 = 0                then 'Ingresado'::ticket_status
    else 'Confirmado'::ticket_status
  end,
  encode(extensions.digest('TKT-' || (99213 + n), 'sha256'), 'hex'),
  timestamptz '2026-10-20 10:00:00-05' + n * interval '37 minutes'
from generate_series(1, 100) as n
cross join lateral (select case
    when n <= 70 then 'sunset-2026'
    when n <= 85 then 'electrowave-2026'
    when n <= 93 then 'indie-sounds'
    else 'neon-summer-2025' end as slug) s
join public.events e on e.slug = s.slug
cross join lateral (select case
    when n = 1 then 'VIP Gold'
    else (array['General','General','General','General','General','General','VIP Lounge','VIP Lounge','VIP Gold','Fast-Track / Palco'])[1 + n % 10]
  end as pass) p
cross join (select
    array['Mateo','Valentina','Santiago','Isabella','Sebastián','Mariana','Daniel','Luciana','Nicolás','Paula',
          'Alejandro','Daniela','Felipe','Natalia','Andrés','Carolina','Esteban','Juliana','Tomás','Manuela'] as fn,
    array['Gómez','Rodríguez','Martínez','López','García','Hernández','Torres','Ramírez','Díaz','Vargas',
          'Castro','Moreno','Ortiz','Silva','Rojas','Herrera','Medina','Cruz','Ríos','Peña'] as ln) a
left join public.profiles c
  on c.id = case when n <= 25 then ('00000000-0000-4000-a000-0000000000' || (11 + (n - 1) % 5)::text)::uuid end
left join public.gates g
  on g.event_id = e.id
 and g.name = case when p.pass = 'General' then (case when n % 2 = 0 then 'Puerta 1' else 'Puerta 2' end) else 'Puerta 3' end
on conflict (code) do nothing;

-- ---------- Registro de accesos ----------
-- Un ingreso válido por cada boleto ya ingresado.
insert into public.access_logs (ticket_id, event_id, gate_id, staff_id, input, method, result, scanned_at)
select t.id, t.event_id, t.gate_id,
       case when right(t.code, 5)::int % 2 = 0 then '00000000-0000-4000-a000-000000000002'::uuid
            else '00000000-0000-4000-a000-000000000003'::uuid end,
       'EVENTSMART:' || t.code, 'qr', 'valid',
       timestamptz '2026-10-24 16:00:00-05' + (right(t.code, 5)::int % 100) * interval '4 minutes'
from public.tickets t
where t.status = 'Ingresado'
  and not exists (select 1 from public.access_logs l where l.ticket_id = t.id and l.result = 'valid');

-- Intentos de reingreso (boleto ya usado) en los primeros 4 ingresos de Sunset.
insert into public.access_logs (ticket_id, event_id, gate_id, staff_id, input, method, result, scanned_at)
select l.ticket_id, l.event_id, l.gate_id, l.staff_id, l.input, 'qr', 'used', l.scanned_at + interval '25 minutes'
from public.access_logs l
join public.events e on e.id = l.event_id and e.slug = 'sunset-2026'
where l.result = 'valid'
  and not exists (select 1 from public.access_logs x where x.ticket_id = l.ticket_id and x.result = 'used')
order by l.scanned_at
limit 4;

-- Códigos que no existen.
insert into public.access_logs (ticket_id, event_id, gate_id, staff_id, input, method, result, scanned_at)
select null, e.id, g.id, '00000000-0000-4000-a000-000000000002', v.input, 'manual', 'invalid', v.at
from public.events e
join public.gates g on g.event_id = e.id and g.name = 'Puerta 1'
cross join (values
  ('ASDK-001', timestamptz '2026-10-24 19:40:48-05'),
  ('ZZ-000',   timestamptz '2026-10-24 19:52:10-05'),
  ('0000000',  timestamptz '2026-10-24 20:05:31-05')
) as v(input, at)
where e.slug = 'sunset-2026'
  and not exists (select 1 from public.access_logs x where x.input = v.input);

-- ---------- Comprobación ----------
select 'usuarios' as tabla, count(*) from public.profiles
union all select 'eventos',    count(*) from public.events
union all select 'puertas',    count(*) from public.gates
union all select 'boletos',    count(*) from public.tickets
union all select 'accesos',    count(*) from public.access_logs;
