import { timingSafeEqual } from "node:crypto";
import { mailEnabled, sendMail } from "@/lib/mail/send";
import { buildReminderMails } from "@/lib/mail/tickets";
import { createAdminClient } from "@/lib/supabase/admin";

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

  const { data, error } = await supabase
    .from("tickets")
    .select("code, event:events!inner(starts_on, status)")
    .eq("status", "Confirmado")
    .not("owner_id", "is", null)
    .is("reminder_sent_at", null)
    .eq("event.starts_on", tomorrow)
    .neq("event.status", "done")
    .limit(2000);
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const codes = (data as { code: string }[]).map((t) => t.code);
  const mails = await buildReminderMails(supabase, codes);

  let sent = 0;
  const notified: string[] = [];
  for (const mail of mails) {
    if (await sendMail(mail)) {
      sent++;
      notified.push(...(mail.codes ?? []));
    }
  }
  if (notified.length) {
    const { error: markError } = await supabase.from("tickets").update({ reminder_sent_at: new Date().toISOString() }).in("code", notified);
    if (markError) console.error(`[recordatorios] Correos enviados pero sin marcar: ${markError.message}`);
  }

  return Response.json({ date: tomorrow, tickets: codes.length, emails: mails.length, sent });
}
