# EventSmart

Plataforma de eventos con catálogo público, boletos con QR, control de acceso en puerta (staff) y panel de administración.

Next.js 16 (App Router, Cache Components) · Supabase (Auth + Postgres con RLS) · Cloudinary (imágenes) · Tailwind CSS 4.

## Puesta en marcha

1. Instala dependencias: `npm install`
2. Copia `.env.example` a `.env` y completa:
   - `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Supabase → Project Settings → API).
   - `CLOUDINARY_URL` (Cloudinary → Settings → API Keys), con la forma `cloudinary://<api_key>:<api_secret>@<cloud_name>`.
   - `TICKET_QR_SECRET`: clave aleatoria (mínimo 32 caracteres) con la que se firman los QR de los boletos. Genera una con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
3. En Supabase → SQL Editor, ejecuta `supabase/schema.sql` (es re-ejecutable) y, si quieres datos de prueba, `supabase/seed.sql`.
4. Arranca: `npm run dev` y abre http://localhost:3000 (redirige a `/es` o `/en` según el idioma del navegador).

Para probar el escáner QR desde el celular en la red local: `npm run dev:https` y abre `https://<ip-del-pc>:3000/staff`.

### Acceso con Google (opcional)

1. En Google Cloud Console crea un cliente OAuth (tipo "Aplicación web") con la URI de redirección `https://<tu-proyecto>.supabase.co/auth/v1/callback`.
2. En Supabase → Authentication → Sign In / Providers activa **Google** con ese Client ID y Secret.
3. En Supabase → Authentication → URL Configuration agrega `http://localhost:3000/auth/callback` (y la URL de producción) a **Redirect URLs**.

Sin esto, el botón "Continuar con Google" vuelve al login con un aviso de error.

### Correos

Hay dos tipos de correo, y se configuran por separado:

1. **Correos de la app** (confirmación de boletos con su QR, cancelaciones, recordatorio el día antes): salen por SMTP desde el servidor de Next. Completa `SMTP_USER` y `SMTP_PASS` en `.env`. Con Gmail, `SMTP_PASS` es una *contraseña de aplicación* (requiere verificación en 2 pasos). Sin SMTP la app funciona igual y solo deja un aviso en el log.
2. **Correos de la cuenta** (confirmar registro, recuperar contraseña): los envía Supabase Auth. El SMTP incluido en Supabase solo permite unos pocos correos por hora, así que en Supabase → Authentication → **SMTP Settings** activa *Custom SMTP* con los mismos datos de Gmail (host `smtp.gmail.com`, puerto `465`).
   - En Authentication → **Sign In / Providers → Email**, deja activo *Confirm email* para exigir confirmar el correo.
   - En Authentication → **URL Configuration**, la *Site URL* debe ser la URL de la app y `http://localhost:3000/auth/callback` (más la de producción) debe estar en *Redirect URLs*: por ahí vuelven los enlaces de confirmación y de recuperación.
   - **En el idioma de la persona**: al registrarse, la app guarda su idioma en los metadatos del usuario (`locale`: `es` o `en`). En Authentication → **Email Templates** puedes escribir cada plantilla en los dos idiomas con `{{ if eq .Data.locale "en" }}…{{ else }}…{{ end }}`. Los enlaces ya vuelven a la página en su idioma (`/auth/callback?lang=en`).

Los correos de la app salen en el idioma de la cuenta (`profiles.locale`): el del registro, que cada quien cambia en **Mi perfil**.

### Captcha anti-bots (opcional, recomendado en producción)

1. En Cloudflare → **Turnstile** crea un widget para el dominio de la app (y `localhost` para probar). Copia la *site key* en `NEXT_PUBLIC_TURNSTILE_SITE_KEY` y la *secret key* en `TURNSTILE_SECRET_KEY`.
2. En Supabase → Authentication → **Attack Protection** activa *Captcha protection* con Turnstile y la misma *secret key*. Así es Supabase quien exige el captcha en registro, login, recuperación de contraseña y reenvío de confirmación: no se puede saltar llamando a su API.
3. La reserva de boletos la verifica la app con `TURNSTILE_SECRET_KEY`.

Sin las claves no se muestra el captcha y todo funciona igual. **Ojo:** si activas el captcha en Supabase sin poner `NEXT_PUBLIC_TURNSTILE_SITE_KEY` en la app, nadie podrá iniciar sesión.

**Recordatorios:** `GET /api/cron/recordatorios` con `Authorization: Bearer <CRON_SECRET>` avisa a quienes tienen boletos sin usar para eventos que empiezan mañana (cada boleto una sola vez). En Vercel corre solo cada día a las 9:00 (hora de Colombia) según `vercel.json`; en otro hosting prográmalo con cualquier cron. Necesita `SUPABASE_SECRET_KEY`.

## Funcionalidades

- **Catálogo público** con filtros, y formulario de **contacto** que llega a Admin → Mensajes.
- **Ficha del evento** (`/eventos/[slug]`) con descripción, fecha y hora, precios por pase y lugares libres. El cliente con sesión **reserva** uno o varios boletos (un titular por boleto). No hay pasarela de pago: el precio es informativo y se paga en taquilla. El aforo (del evento y de cada pase), el máximo por cuenta y **un boleto por documento** los garantiza la base (`public.reserve_tickets`). Para que nadie use la reserva o la transferencia para averiguar qué documentos tienen boleto o qué correos tienen cuenta, cada respuesta así cuenta como intento: con 5 en una hora la cuenta queda frenada (`abuse_strikes`).
- **Pases por evento**: cada evento define los suyos (nombre libre, precio, zona y aforo propio opcional) desde el formulario del evento.
- **Lista de espera**: en un evento agotado el cliente se anota; si alguien cancela, se avisa por correo a los siguientes (el lugar es de quien reserve primero).
- **Transferencia**: el cliente pasa un boleto sin usar a otra cuenta (antes del día del evento). El boleto cambia de código, así que el QR anterior deja de valer.
- **Cancelación por el cliente** de sus boletos sin usar, hasta el día anterior al evento, si el evento lo permite.
- **Mis boletos**: QR de acceso, descarga del boleto en PDF y archivo de calendario (.ics).
- **Cuenta**: recuperar contraseña (`/recuperar`), reenviar el correo de confirmación desde el login, y **Mi perfil** (`/perfil`) para editar nombre, documento y contraseña.
- **Correos**: confirmación de boletos con su QR, aviso de cancelación y recordatorio el día antes del evento.
- **QR firmados**: el QR lleva `EVENTSMART:<código>.<firma HMAC>`. En puerta, un QR sin firma válida se rechaza como "QR no auténtico"; el ingreso manual por código o documento sigue disponible.
- **Staff**: validación por QR (cámara o lector USB) o documento, historial de la puerta, e incidencias con fotos de evidencia (privadas en Cloudinary: el panel las muestra con enlaces firmados que caducan). Solo admite ingresos el día del evento (o si el admin lo marca "En curso").
- **Modo sin conexión del escáner**: el dispositivo guarda los boletos del evento de su puerta (con el hash de cada QR, nunca el QR) y, si se cae la señal, valida con esa copia; las lecturas se envían solas al volver la conexión y los conflictos (un boleto que entró por dos puertas sin señal) se avisan en pantalla.
- **Admin**: dashboard, eventos, asistentes (reservas, cancelación, exportación CSV/Excel), accesos en vivo (puertas, pausa global de validación, incidencias), usuarios, mensajes y reportes (padrón en Excel, informe en PDF).

## Idiomas

La parte del cliente (catálogo, ficha del evento, contacto, páginas informativas, cuenta, Mis Boletos, Mi perfil y los correos) está en **español e inglés**, con el idioma en la URL: `/es/...` y `/en/...`. El panel de admin y el de staff siguen solo en español y sin prefijo.

- Una URL sin idioma (`/eventos/x`, enlaces viejos o `redirect("/login")` del servidor) la redirige `proxy.ts` al idioma de la cookie `NEXT_LOCALE` o, si no hay, al del navegador (`Accept-Language`).
- Los textos viven en `lib/i18n/dictionaries/` (`es.ts` es la referencia y `en.ts` debe tener las mismas claves: lo comprueba `tests/unit/i18n.test.ts`). Los textos con datos son funciones.
- Páginas: `getPageDictionary()` (`lib/i18n/page.ts`). Server actions y route handlers: `getRequestDictionary()` (`lib/i18n/server.ts`), que lee el idioma de la cabecera que pone el proxy. Componentes cliente: `useT()` y el `Link` de `components/i18n/Link.tsx`, que antepone el idioma.
- Los mensajes de reglas de negocio de la base (`raise exception … P0001`) están en español; `lib/i18n/dbMessages.ts` los traduce. Si agregas uno nuevo, agrégalo ahí (el test falla si falta).
- Cada página declara `alternates` (hreflang) a su versión en el otro idioma.

## Accesibilidad

Objetivo: WCAG 2.1 AA. Lo que se cuida en el código:

- Enlace "Saltar al contenido", `lang` correcto en `<html>`, un `h1` por página y landmarks (`header`, `nav`, `main`, `footer`).
- Formularios con etiqueta en cada campo, errores con `role="alert"` y `aria-describedby`, y foco en la confirmación tras reservar o enviar.
- Diálogo de transferencia con `<dialog>` nativo (atrapa el foco, cierra con Escape y devuelve el foco al botón).
- Escáner de staff: cada lectura se anuncia por lector de pantalla (`ResultAnnouncer`), el resultado no depende solo del color, campos y botones con nombre, y la página permite hacer zoom.
- Contraste AA en los grises de texto (`--color-muted`, `--color-faint`) y en las etiquetas de estado.
- El preloader de la portada se omite con `prefers-reduced-motion` y se puede saltar con teclado.

Los e2e pasan [axe](https://github.com/dequelabs/axe-core) por las páginas principales en los dos idiomas (ver abajo). axe no lo encuentra todo: conviene probar con teclado y con un lector de pantalla (NVDA, VoiceOver o TalkBack en el escáner) antes de cambios grandes de interfaz.

## Roles

| Rol | Entra a | Puede |
| --- | --- | --- |
| `user` | `/mis-boletos` | Reservar boletos, ver su QR y cancelarlos |
| `staff` | `/staff` | Validar boletos en una puerta |
| `admin` | `/admin` | Gestionar eventos, usuarios, asistentes y reportes |

Todo usuario nuevo se registra como `user`. El primer administrador se asigna a mano en Supabase:

```sql
update public.profiles set role = 'admin' where email = 'tu@correo.com';
```

## Estructura

- `app/[lang]/` — parte del cliente con idioma en la URL: `(public)` catálogo y páginas informativas, `(auth)` login y registro, `mis-boletos`, `perfil`.
- `app/admin/`, `app/staff/` — paneles (en español, sin prefijo). Cada zona tiene su propio layout raíz.
- `lib/i18n/` — idiomas, diccionarios y utilidades de rutas (ver **Idiomas**).
- `lib/services/` — acceso a datos (solo servidor). Cada función vuelve a exigir el rol; RLS lo comprueba otra vez en la base.
- `lib/auth.ts` — sesión y `requireRole`.
- `lib/types/supabase.ts` — tipos de la base **generados** desde `supabase/schema.sql` (no se edita a mano; ver `npm run db:types`).
- `proxy.ts` — refresca la sesión, decide el idioma y bloquea las zonas privadas sin sesión.
- `supabase/` — esquema, políticas RLS y datos de prueba; `config.toml` es solo para el Supabase local de los tests.
- `tests/unit/` — tests de lógica pura; `tests/db/` — tests de las funciones y políticas RLS contra un Supabase local; `tests/e2e/` — tests end-to-end con Playwright.

## Scripts

- `npm run dev` — desarrollo
- `npm run build` / `npm start` — producción
- `npm run lint` — ESLint
- `npm run typecheck` — genera los tipos de rutas de Next y corre `tsc`
- `npm test` — tests unitarios (QR firmados, modo sin conexión del escáner, reglas de boletos)
- `npm run test:db` — tests de la base (ver abajo)
- `npm run test:e2e` — tests end-to-end con Playwright y axe (ver abajo)
- `npm run db:types` — regenera `lib/types/supabase.ts` desde el Supabase local. Córrelo después de cambiar `supabase/schema.sql` (y de aplicarlo, p. ej. con `npm run test:db`): la CI falla si los tipos quedan desactualizados.

## Tests

**Unitarios** (`npm test`): no necesitan nada más.

**De base** (`npm run test:db`): prueban `reserve_tickets`, `cancel_my_ticket`, `transfer_my_ticket`, las políticas RLS y los triggers de `supabase/schema.sql` llamando a la API como lo haría un cliente con su sesión. Corren contra un **Supabase local** (requiere Docker):

```bash
npx supabase start     # la primera vez descarga las imágenes
npm run test:db        # aplica supabase/schema.sql y corre los tests
npx supabase stop
```

Las claves se leen de `supabase status`; también se pueden pasar con `SUPABASE_TEST_URL`, `SUPABASE_TEST_ANON_KEY`, `SUPABASE_TEST_SERVICE_KEY` y `SUPABASE_TEST_DB_URL`. Por seguridad se niegan a correr si la base no es local: nunca usan las claves de `.env`.

**End-to-end** (`npm run test:e2e`): Playwright recorre los flujos críticos en un navegador real: registro e inicio de sesión, reserva, el boleto con su QR y su PDF en Mis Boletos, validación en puerta (válido, ya utilizado, inexistente), cambio de idioma, y una revisión de accesibilidad con axe (WCAG 2.1 AA) de las páginas principales en español e inglés. También usan el **Supabase local**:

```bash
npx supabase start
npx playwright install chromium   # la primera vez
npm run test:e2e
```

`playwright.config.ts` aplica `supabase/schema.sql`, compila la app con las claves del Supabase local en el puerto 3100 (pisa la carpeta `.next`) y vacía cualquier otra clave de `.env` (SMTP, Cloudinary, Turnstile): las pruebas no envían correos ni tocan servicios reales. Igual que los tests de base, se niegan a correr si la base no es local. Cada test crea sus propios usuarios y eventos.

**CI**: `.github/workflows/ci.yml` corre typecheck, lint y los tests unitarios, y en paralelo los tests de base (con la comprobación de que los tipos generados están al día) y los e2e, en cada pull request y en cada push a `main`. Si fallan los e2e, el reporte de Playwright (con trazas) queda como artefacto.
