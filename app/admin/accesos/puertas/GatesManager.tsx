"use client";

import { startTransition, useActionState, useEffect, useState, useTransition } from "react";
import type { AdminGate } from "@/lib/services/admin";
import { Button, Card, FormError, FormField, Modal, TableShell, fmt, inputCls } from "../../_components/ui";
import { deleteGate, saveGate } from "../actions";

export default function GatesManager({ eventId, gates }: { eventId: string; gates: AdminGate[] }) {
  // null: cerrado · "new": creando · una puerta: editándola
  const [editing, setEditing] = useState<AdminGate | "new" | null>(null);

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[16px] font-extrabold text-ink">Puertas del evento</h3>
          <p className="mt-0.5 text-[12px] text-muted">{gates.length === 1 ? "1 puerta configurada" : `${gates.length} puertas configuradas`}</p>
        </div>
        <Button variant="primary" onClick={() => setEditing("new")}>
          ＋ Agregar Puerta
        </Button>
      </div>

      <TableShell>
        <table className="w-full min-w-[640px] text-left text-[12.5px]">
          <thead>
            <tr className="border-b border-slate-200 text-[10.5px] font-extrabold tracking-[0.06em] text-muted">
              <th className="py-2.5">PUERTA</th>
              <th>ZONA / ACCESO</th>
              <th>TERMINAL</th>
              <th>BOLETOS ASIGNADOS</th>
              <th>LECTURAS</th>
              <th className="text-right">ACCIONES</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {gates.map((g) => (
              <tr key={g.id}>
                <td className="py-3 font-bold text-ink">{g.name}</td>
                <td className="text-muted">{g.zone}</td>
                <td className="font-mono text-muted">{g.terminal ?? "—"}</td>
                <td className="text-muted">{fmt(g.tickets)}</td>
                <td className="text-muted">{fmt(g.scans)}</td>
                <td>
                  <div className="flex justify-end gap-3">
                    <button type="button" onClick={() => setEditing(g)} className="cursor-pointer text-[12px] font-bold text-brand hover:underline">
                      Editar
                    </button>
                    <DeleteGate gate={g} />
                  </div>
                </td>
              </tr>
            ))}
            {gates.length === 0 && (
              <tr>
                <td colSpan={6} className="py-10 text-center text-muted">
                  Este evento no tiene puertas. Agrega al menos una para que el staff pueda validar boletos.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </TableShell>

      {editing && (
        <GateForm
          key={editing === "new" ? "new" : editing.id}
          eventId={eventId}
          gate={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </Card>
  );
}

function GateForm({ eventId, gate, onClose }: { eventId: string; gate: AdminGate | null; onClose: () => void }) {
  const [state, action, saving] = useActionState(saveGate, undefined);
  const f = state?.fields ?? {};

  // Guardado: se cierra el formulario (la lista ya se refrescó con revalidatePath).
  useEffect(() => {
    if (state?.ok) onClose();
  }, [state, onClose]);

  return (
    <Modal title={gate ? `Editar ${gate.name}` : "Nueva puerta"} onClose={onClose}>
      {/* Envío manual: con action={…} React vacía el formulario y se perdería lo escrito si hay un error. */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          startTransition(() => action(fd));
        }}
        className="space-y-4"
      >
        <input type="hidden" name="eventId" value={eventId} />
        {gate && <input type="hidden" name="id" value={gate.id} />}
        <FormError>{state?.error}</FormError>
        <FormField label="Nombre" error={f.name}>
          <input name="name" required maxLength={60} defaultValue={gate?.name} placeholder="Puerta 4" className={inputCls} autoFocus />
        </FormField>
        <FormField label="Zona / acceso" error={f.zone}>
          <input name="zone" required maxLength={80} defaultValue={gate?.zone} placeholder="Acceso General Oriente" className={inputCls} />
        </FormField>
        <FormField label="Terminal (opcional)" error={f.terminal} hint="Identificador del equipo o molinete, p. ej. #ES-04.">
          <input name="terminal" maxLength={20} defaultValue={gate?.terminal ?? ""} placeholder="#ES-04" className={`${inputCls} font-mono`} />
        </FormField>
        <div className="flex justify-end gap-2.5 pt-2">
          <Button onClick={onClose}>Cancelar</Button>
          <button
            type="submit"
            disabled={saving}
            className="cursor-pointer rounded-lg bg-brand px-5 py-2.5 text-[12.5px] font-bold text-white hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70"
          >
            {saving ? "Guardando…" : gate ? "Guardar cambios" : "Crear puerta"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function DeleteGate({ gate }: { gate: AdminGate }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const remove = () => {
    const usage =
      gate.tickets + gate.scans > 0
        ? `\n\nTiene ${gate.tickets} boleto(s) asignado(s) y ${gate.scans} lectura(s). Los boletos quedarán sin puerta y el historial se conserva.`
        : "";
    if (!window.confirm(`¿Borrar ${gate.name}?${usage}`)) return;
    startTransition(async () => {
      setError(null);
      const res = await deleteGate(gate.id);
      if (res.error) setError(res.error);
    });
  };

  return (
    <span className="flex flex-col items-end">
      <button type="button" onClick={remove} disabled={pending} className="cursor-pointer text-[12px] font-bold text-rose-600 hover:underline disabled:cursor-wait disabled:opacity-60">
        {pending ? "Borrando…" : "Borrar"}
      </button>
      {error && <span className="text-[11px] font-semibold text-rose-600">{error}</span>}
    </span>
  );
}
