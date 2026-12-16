/** Título de las pantallas de cuenta: "Inicia sesión en Eventsmart" (la marca en tipografía script). */
export function AuthTitle({ lead, subtitle }: { lead: string; subtitle: string }) {
  return (
    <header className="mb-6">
      <h1 className="text-[28px] font-extrabold leading-tight tracking-[-0.02em] text-ink">
        {lead}{" "}
        <span className="inline-block align-[-3px] font-script text-[1.35em] font-normal tracking-normal text-brand">Eventsmart</span>
      </h1>
      <p className="mt-1 text-[13px] text-muted">{subtitle}</p>
    </header>
  );
}
