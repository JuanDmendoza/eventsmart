"use client";

import { useState, useTransition } from "react";
import type { AdminUser } from "@/lib/services/users";
import type { UserRole } from "@/lib/types";
import { Badge, Card, Pagination, TableShell, fmt, type Tone } from "../_components/ui";
import { setUserActive, updateUserRole } from "./actions";

type Filter = "all" | UserRole | "inactive";

const PAGE_SIZE = 20;

const ROLE_INFO: Record<UserRole, { label: string; tone: Tone }> = {
  user: { label: "Cliente", tone: "blue" },
  staff: { label: "Staff", tone: "green" },
  admin: { label: "Administrador", tone: "purple" },
};

const ROLES = Object.keys(ROLE_INFO) as UserRole[];

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

/** "2026-11-30" → "30 Nov 2026" */
const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const formatDay = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};

export default function UsersTable({ users, meId }: { users: AdminUser[]; meId: string }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const query = q.trim().toLowerCase();

  const filters: { id: Filter; label: string }[] = [
    { id: "all", label: "Todos" },
    { id: "user", label: "Clientes" },
    { id: "staff", label: "Staff" },
    { id: "admin", label: "Administradores" },
    { id: "inactive", label: "Desactivados" },
  ];

  // Los filtros por rol muestran solo cuentas activas; las desactivadas tienen su propio filtro.
  const inFilter = (u: AdminUser, f: Filter) =>
    f === "all" || (f === "inactive" ? !u.active : u.active && u.role === f);

  const matching = users.filter(
    (u) =>
      inFilter(u, filter) &&
      (!query || `${u.name} ${u.email ?? ""} ${u.dni ?? ""}`.toLowerCase().includes(query)),
  );
  const pageCount = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const from = (current - 1) * PAGE_SIZE;
  const rows = matching.slice(from, from + PAGE_SIZE);

  return (
    <>
      <Card className="mb-5">
        <label className="relative flex items-center">
          <svg className="pointer-events-none absolute left-3.5 text-faint" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar por nombre, correo o documento..."
            className="w-full rounded-lg border border-slate-200 py-2.5 pl-10 pr-3 text-[12.5px] outline-none placeholder:text-faint focus:border-brand focus:ring-3 focus:ring-brand/12"
          />
        </label>

        <div className="mt-4 flex flex-wrap gap-2">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setFilter(f.id);
                setPage(1);
              }}
              className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition-colors ${
                filter === f.id ? "border-brand bg-brand text-white" : "border-slate-200 bg-slate-50 text-ink hover:bg-slate-100"
              }`}
            >
              {f.label} ({fmt(users.filter((u) => inFilter(u, f.id)).length)})
            </button>
          ))}
        </div>
      </Card>

      <Card>
        <TableShell>
          <table className="w-full min-w-[820px] text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-slate-200 text-[10.5px] font-extrabold tracking-[0.06em] text-muted">
                <th className="py-2.5">USUARIO</th>
                <th>DOCUMENTO</th>
                <th>REGISTRO</th>
                <th>ACTIVIDAD</th>
                <th>ROL</th>
                <th>ESTADO</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((u) => (
                <tr key={u.id} className={`transition-colors hover:bg-slate-50/70 ${u.active ? "" : "bg-slate-50/60 text-muted"}`}>
                  <td className="py-3">
                    <div className="flex items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-brand-border bg-brand-surface text-[11px] font-extrabold text-brand">
                        {initialsOf(u.name)}
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 font-bold text-ink">
                          {u.name}
                          {u.id === meId && <Badge>Tú</Badge>}
                        </span>
                        <span className="block truncate text-[11.5px] text-muted">{u.email ?? "—"}</span>
                      </span>
                    </div>
                  </td>
                  <td className="font-mono text-slate-600">{u.dni ?? "—"}</td>
                  <td className="text-[12px] text-muted">{formatDay(u.joinedOn)}</td>
                  <td className="text-[12px] text-muted">
                    {u.role === "user" ? (
                      <>
                        <strong className="text-ink">{fmt(u.tickets)}</strong> {u.tickets === 1 ? "boleto" : "boletos"}
                      </>
                    ) : (
                      <>
                        <strong className="text-ink">{fmt(u.scans)}</strong> lecturas en puerta
                      </>
                    )}
                  </td>
                  <td>
                    <RoleControl user={u} isMe={u.id === meId} />
                  </td>
                  <td>
                    <StatusControl user={u} isMe={u.id === meId} />
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-muted">
                    {users.length === 0 ? "Aún no hay usuarios registrados." : "Ningún usuario coincide con la búsqueda."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableShell>
        <Pagination
          page={current}
          pageCount={pageCount}
          onPage={setPage}
          summary={
            matching.length === 0 ? (
              "Sin registros"
            ) : (
              <>
                Mostrando{" "}
                <strong className="text-ink">
                  {from + 1} - {from + rows.length}
                </strong>{" "}
                de <strong className="text-ink">{fmt(matching.length)}</strong> usuarios
              </>
            )
          }
        />
      </Card>
    </>
  );
}

/** Selector de rol de una fila. El propio rol solo se muestra (no se puede cambiar). */
function RoleControl({ user, isMe }: { user: AdminUser; isMe: boolean }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (isMe) return <Badge tone={ROLE_INFO[user.role].tone}>{ROLE_INFO[user.role].label}</Badge>;

  const change = (role: UserRole) => {
    if (role === user.role) return;
    // Dar o quitar acceso total al panel merece una confirmación.
    if (role === "admin" || user.role === "admin") {
      const msg =
        role === "admin"
          ? `¿Dar acceso de administrador a ${user.name}? Podrá gestionar eventos, usuarios y reportes.`
          : `¿Quitar el acceso de administrador a ${user.name}?`;
      if (!window.confirm(msg)) return;
    }
    setError(null);
    startTransition(async () => {
      const res = await updateUserRole(user.id, role);
      if (res.error) setError(res.error);
    });
  };

  return (
    <div>
      <select
        value={user.role}
        disabled={pending}
        onChange={(e) => change(e.target.value as UserRole)}
        aria-label={`Rol de ${user.name}`}
        className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] font-bold text-ink outline-none transition-colors hover:border-slate-300 focus:border-brand disabled:cursor-wait disabled:opacity-60"
      >
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {ROLE_INFO[r].label}
          </option>
        ))}
      </select>
      {error && <p className="mt-1 max-w-[220px] text-[11px] font-semibold text-rose-600">{error}</p>}
    </div>
  );
}

/**
 * Estado de la cuenta y botón para desactivarla o reactivarla. No hay "eliminar": una cuenta
 * borrada dejaría sus boletos y lecturas en puerta sin dueño.
 */
function StatusControl({ user, isMe }: { user: AdminUser; isMe: boolean }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const toggle = () => {
    const msg = user.active
      ? `¿Desactivar la cuenta de ${user.name}? No podrá iniciar sesión, pero sus boletos e historial se conservan.`
      : `¿Reactivar la cuenta de ${user.name}?`;
    if (!window.confirm(msg)) return;
    setError(null);
    startTransition(async () => {
      const res = await setUserActive(user.id, !user.active);
      if (res.error) setError(res.error);
    });
  };

  return (
    <div className="flex flex-col items-start gap-1.5">
      {user.active ? (
        <Badge tone="green" dot>
          Activa
        </Badge>
      ) : (
        <span title={user.deactivatedOn ? `Desde el ${formatDay(user.deactivatedOn)}` : undefined}>
          <Badge tone="red">Desactivada</Badge>
        </span>
      )}
      {!isMe && (
        <button
          type="button"
          disabled={pending}
          onClick={toggle}
          className={`cursor-pointer text-[11.5px] font-bold transition-colors disabled:cursor-wait disabled:opacity-60 ${
            user.active ? "text-rose-600 hover:text-rose-700" : "text-brand hover:text-brand-dark"
          }`}
        >
          {pending ? "Guardando…" : user.active ? "Desactivar" : "Reactivar"}
        </button>
      )}
      {error && <p className="max-w-[200px] text-[11px] font-semibold text-rose-600">{error}</p>}
    </div>
  );
}
