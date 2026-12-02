import type { Metadata } from "next";
import { Anton, Pinyon_Script, Plus_Jakarta_Sans, Space_Grotesk } from "next/font/google";
import "./globals.css";
import SessionProvider from "@/components/layout/SessionProvider";
import { getNavSession } from "@/lib/navSession";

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

export const metadata: Metadata = {
  title: "EventSmart",
  description: "Gestión de eventos, aforo y accesos en tiempo real",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${jakarta.variable} ${anton.variable} ${pinyon.variable} ${grotesk.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {/* La sesión se pide aquí (sin await) y se reutiliza en cada navegación: el navbar no vuelve a esperar. */}
        <SessionProvider session={getNavSession()}>{children}</SessionProvider>
      </body>
    </html>
  );
}
