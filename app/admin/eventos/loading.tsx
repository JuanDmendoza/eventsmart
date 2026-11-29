export default function Loading() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Cargando eventos">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ))}
    </div>
  );
}
