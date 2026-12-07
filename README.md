# EventSmart

Plataforma de eventos con catálogo público, boletos con QR, control de acceso en puerta (staff) y panel de administración.

Next.js 16 (App Router, Cache Components) · Supabase (Auth + Postgres con RLS) · Cloudinary (imágenes) · Tailwind CSS 4.

## Puesta en marcha

1. Instala dependencias: `npm install`
2. Copia `.env.example` a `.env` y completa:
   - `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Supabase → Project Settings → API).
   - `CLOUDINARY_URL` (Cloudinary → Settings → API Keys), con la forma `cloudinary://<api_key>:<api_secret>@<cloud_name>`.
3. En Supabase → SQL Editor, ejecuta `supabase/schema.sql` (es re-ejecutable) y, si quieres datos de prueba, `supabase/seed.sql`.
4. Arranca: `npm run dev` y abre http://localhost:3000.

Para probar el escáner QR desde el celular en la red local: `npm run dev:https` y abre `https://<ip-del-pc>:3000/staff`.

### Acceso con Google (opcional)

1. En Google Cloud Console crea un cliente OAuth (tipo "Aplicación web") con la URI de redirección `https://<tu-proyecto>.supabase.co/auth/v1/callback`.
2. En Supabase → Authentication → Sign In / Providers activa **Google** con ese Client ID y Secret.
3. En Supabase → Authentication → URL Configuration agrega `http://localhost:3000/auth/callback` (y la URL de producción) a **Redirect URLs**.

Sin esto, el botón "Continuar con Google" vuelve al login con un aviso de error.

## Funcionalidades

- **Catálogo público** con filtros, y formulario de **contacto** que llega a Admin → Mensajes.
- **Mis boletos**: QR de acceso, descarga del boleto en PDF y archivo de calendario (.ics).
- **Staff**: validación por QR (cámara o lector USB) o documento, historial de la puerta, e incidencias con fotos de evidencia.
- **Admin**: dashboard, eventos, asistentes (reservas, cancelación, exportación CSV/Excel), accesos en vivo (puertas, pausa global de validación, incidencias), usuarios, mensajes y reportes (padrón en Excel, informe en PDF).

## Roles

| Rol | Entra a | Puede |
| --- | --- | --- |
| `user` | `/mis-boletos` | Ver sus boletos y su QR |
| `staff` | `/staff` | Validar boletos en una puerta |
| `admin` | `/admin` | Gestionar eventos, usuarios, asistentes y reportes |

Todo usuario nuevo se registra como `user`. El primer administrador se asigna a mano en Supabase:

```sql
update public.profiles set role = 'admin' where email = 'tu@correo.com';
```

## Estructura

- `app/` — rutas: `(public)` catálogo y páginas informativas, `(auth)` login y registro, `admin`, `staff`, `mis-boletos`.
- `lib/services/` — acceso a datos (solo servidor). Cada función vuelve a exigir el rol; RLS lo comprueba otra vez en la base.
- `lib/auth.ts` — sesión y `requireRole`.
- `proxy.ts` — refresca la sesión y bloquea las zonas privadas sin sesión.
- `supabase/` — esquema, políticas RLS y datos de prueba.

## Scripts

- `npm run dev` — desarrollo
- `npm run build` / `npm start` — producción
- `npm run lint` — ESLint
