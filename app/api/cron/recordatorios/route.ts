import { timingSafeEqual } from "node:crypto";
import { mailEnabled, sendMail } from "@/lib/mail/send";
import { buildReminderMails } from "@/lib/mail/tickets";
import { createAdminClient } from "@/lib/supabase/admin";

/** Segundos que Vercel deja correr esta ruta: con miles de boletos el envío uno a uno tarda. */
export const maxDuration = 300;

/** Filas por consulta (Supabase corta cada respuesta en ~1000) y boletos por lote de correos. */
const PAGE = 1000;
const BATCH_CODES = 100;

/**
 * Recordatorio por correo a quienes tienen boletos sin usar para un evento que empieza mañana
 * (hora de Colombia). Pensado para correr una vez al día (ver vercel.json o cualquier cron):
 *   GET /api/cron/recordatorios   con   Authorization: Bearer <CRON_SECRET>
 * Cada boleto se avisa una sola vez (tickets.reminder_sent_at), así que repetir la llamada no duplica correos.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  if (!secret || given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) {
    return Response.json({ error: "No autorizado." }, { status: 401 });
  }
  if (!mailEnabled()) return Response.json({ error: "SMTP sin configurar." }, { status: 503 });

  const supabase = createAdminClient();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
  const [y, m, d] = today.split("-").map(Number);
  const tomorrow = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);

  // 1) Todos los boletos pendientes, por páginas (una sola consulta se corta en ~1000 filas).
  type Row = { code: string; owner_id: string; event_id: string };
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("tickets")
      .select("code, owner_id, event_id, event:events!inner(starts_on, status)")
      .eq("status", "Confirmado")
      .not("owner_id", "is", null)
      .is("reminder_sent_at", null)
      .eq("event.starts_on", tomorrow)
      .neq("event.status", "done")
      .order("code")
      .range(from, from + PAGE - 1);
    if (error) return Response.json({ error: error.message }, { status: 500 });
    rows.push(...(data as unknown as Row[]));
    if (data.length < PAGE) break;
  }

  // 2) Lotes de ~100 boletos sin partir a una persona: sus boletos del mismo evento van en un solo correo.
  const byPerson = new Map<string, string[]>();
  for (const r of rows) byPerson.set(`${r.owner_id}|${r.event_id}`, [...(byPerson.get(`${r.owner_id}|${r.event_id}`) ?? []), r.code]);
  const batches: string[][] = [];
  let current: string[] = [];
  for (const codes of byPerson.values()) {
    if (current.length > 0 && current.length + codes.length > BATCH_CODES) {
      batches.push(current);
      current = [];
    }
    current.push(...codes);
  }
  if (current.length > 0) batches.push(current);

  // 3) Cada lote arma sus correos (la URL de la consulta se mantiene corta) y cada correo enviado se
  //    marca al instante: si la ejecución se corta a la mitad, repetirla no reenvía lo que ya salió.
  let emails = 0;
  let sent = 0;
  let notBuilt = 0;
  for (const codes of batches) {
    const mails = await buildReminderMails(supabase, codes);
    emails += mails.length;
    notBuilt += codes.length - mails.reduce((n, mail) => n + (mail.codes?.length ?? 0), 0);

    for (const mail of mails) {
      if (!(await sendMail(mail))) continue;
      sent++;
      const { error: markError } = await supabase
        .from("tickets")
        .update({ reminder_sent_at: new Date().toISOString() })
        .in("code", mail.codes ?? []);
      if (markError) console.error(`[recordatorios] Correo enviado pero sin marcar (${mail.codes?.join(", ")}): ${markError.message}`);
    }
  }

  // notBuilt: boletos sin correo (dueño sin correo o falla al leerlos); quedan sin marcar y se ven en el log.
  return Response.json({ date: tomorrow, tickets: rows.length, batches: batches.length, emails, sent, notBuilt });
}
