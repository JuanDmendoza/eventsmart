export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Cargando datos del panel">
      <div className="mb-6 h-12 w-80 animate-pulse rounded-lg bg-slate-200/70" />
      <div className="mb-5 grid gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white" />
    </div>
  );
}
