import type { Metadata } from "next";
import Link from "next/link";
import InfoPage from "@/components/layout/InfoPage";

export const metadata: Metadata = {
  title: "Soporte Técnico · EventSmart",
};

const topics = [
  { title: "Mi QR no escanea", text: "Sube el brillo de la pantalla y limpia el lente. Si persiste, muestra tu documento: el personal puede validar tu entrada de forma manual." },
  { title: "No me llega mi boleto", text: "Revisa tu carpeta de spam y que el correo de tu cuenta sea correcto. También lo encuentras en la sección Mis Boletos." },
  { title: "Mi boleto aparece como ya usado", text: "Cada boleto permite un solo ingreso. Si no fuiste tú, repórtalo de inmediato y lo investigamos." },
  { title: "No puedo iniciar sesión", text: "Verifica tu correo y contraseña. Si los olvidaste, usa la opción de recuperar contraseña en la pantalla de inicio de sesión." },
  { title: "Problemas en la puerta del evento", text: "Acércate al módulo de soporte más cercano o a cualquier miembro del personal con chaleco EventSmart." },
];

export default function SoportePage() {
  return (
    <InfoPage
      title="Soporte"
      accent="Técnico"
      intro="Soluciones rápidas a los problemas más comunes con tus boletos y tu cuenta."
    >
      <div className="space-y-3">
        {topics.map((t) => (
          <details key={t.title} className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <summary className="flex cursor-pointer list-none items-center justify-between text-[14px] font-extrabold text-ink">
              {t.title}
              <span className="text-brand transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">{t.text}</p>
          </details>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-border bg-brand-surface p-5">
        <div>
          <p className="text-[14px] font-extrabold text-ink">¿No encontraste lo que buscabas?</p>
          <p className="text-[12.5px] text-muted">Nuestro equipo te responde en menos de 24 horas.</p>
        </div>
        <Link
          href="/contacto"
          className="rounded-lg bg-brand px-4 py-2.5 text-[13px] font-bold text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] transition-all hover:-translate-y-px hover:bg-brand-dark"
        >
          Contactar al equipo
        </Link>
      </div>
    </InfoPage>
  );
}
