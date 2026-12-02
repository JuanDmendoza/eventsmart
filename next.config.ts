import type { NextConfig } from "next";

// Cuenta de Cloudinary (de CLOUDINARY_URL = cloudinary://key:secret@<cloud_name>),
// para que next/image acepte solo las imágenes de eventos de esta cuenta.
const cloudName = process.env.CLOUDINARY_URL ? new URL(process.env.CLOUDINARY_URL).hostname : null;

const nextConfig: NextConfig = {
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
