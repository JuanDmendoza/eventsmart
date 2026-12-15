import { Anton, Pinyon_Script, Plus_Jakarta_Sans, Space_Grotesk } from "next/font/google";
import "@/app/globals.css";

/* =========================================================
   <html> y <body> comunes de los layouts raíz:
   - app/[lang]/layout.tsx  → parte pública, en el idioma de la URL.
   - app/admin/layout.tsx y app/staff/layout.tsx → paneles, en español.
   Hay varios layouts raíz porque el idioma es el primer segmento de
   la URL solo en la parte pública.
   ========================================================= */

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const anton = Anton({
  variable: "--font-anton",
  subsets: ["latin"],
  weight: "400",
});

const pinyon = Pinyon_Script({
  variable: "--font-pinyon",
  subsets: ["latin"],
  weight: "400",
});

const grotesk = Space_Grotesk({
  variable: "--font-grotesk",
  subsets: ["latin"],
  weight: ["500", "700"],
});

export default function RootDocument({ lang, children }: { lang: string; children: React.ReactNode }) {
  return (
    <html lang={lang} className={`${jakarta.variable} ${anton.variable} ${pinyon.variable} ${grotesk.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
