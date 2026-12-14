import type { NextConfig } from "next";

// Cuenta de Cloudinary (de CLOUDINARY_URL = cloudinary://key:secret@<cloud_name>),
// para que next/image acepte solo las imágenes de eventos de esta cuenta.
const cloudName = process.env.CLOUDINARY_URL ? new URL(process.env.CLOUDINARY_URL).hostname : null;

const isDev = process.env.NODE_ENV === "development";
const supabaseOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : "";

/**
 * Content-Security-Policy sin nonces: con cacheComponents / Partial Prerendering el HTML estático no
 * puede llevar un nonce por request (ver node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md),
 * así que los scripts en línea de Next quedan permitidos. Lo que sí se cierra: de dónde se cargan
 * recursos, a dónde puede conectarse el navegador, a dónde se envían formularios y quién puede
 * meter la app en un iframe.
 * - img: Cloudinary (eventos; incidencias, que llegan por enlaces de descarga firmados de api.cloudinary.com)
 *   y blob:/data: (vista previa de fotos y QR).
 * - connect: subida firmada de fotos a api.cloudinary.com.
 * - form-action: el acceso con Google es una server action que redirige a Supabase y de ahí a Google.
 * - challenges.cloudflare.com: captcha anti-bots (Turnstile), con su script y su iframe.
 */
const TURNSTILE = "https://challenges.cloudflare.com";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${TURNSTILE}${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https://res.cloudinary.com https://api.cloudinary.com",
  "font-src 'self'",
  `connect-src 'self' https://api.cloudinary.com ${TURNSTILE}`,
  `frame-src ${TURNSTILE}`,
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  `form-action 'self' ${supabaseOrigin} https://accounts.google.com`.trim(),
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // La cámara solo la usa el escáner del staff (mismo origen); el resto no se usa.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()" },
  // HSTS solo en producción: en desarrollo rompería http://localhost.
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  images: {
    remotePatterns: cloudName
      ? [{ protocol: "https", hostname: "res.cloudinary.com", pathname: `/${cloudName}/image/upload/**` }]
      : [],
  },
  // Permite abrir el servidor de desarrollo desde el celular en la red local
  // (p. ej. https://192.168.1.25:3000/staff para probar el escáner QR).
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*"],
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
