"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { translateDbMessage } from "@/lib/i18n/dbMessages";
import { revalidatePublicPath } from "@/lib/i18n/revalidate";
import { getRequestDictionary } from "@/lib/i18n/server";
import { sendLater } from "@/lib/mail/send";
import { buildCancelledMails, buildIssuedMails, prepareTransferSentMail } from "@/lib/mail/tickets";
import { notifyWaitlistLater } from "@/lib/mail/waitlist";
import { DOC_RE } from "@/lib/text";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const CODE_RE = /^[A-Z0-9-]{1,40}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** El cliente cancela uno de sus boletos sin usar. Las reglas viven en public.cancel_my_ticket. */
export async function cancelMyTicket(code: string): Promise<{ error?: string }> {
  const { locale, t } = await getRequestDictionary();
  if (!(await getSessionUser())) return { error: t.common.signInAgain };
  if (typeof code !== "string" || !CODE_RE.test(code)) return { error: t.common.invalidRequest };

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_my_ticket", { p_code: code });
  if (error) {
    if (error.code === "P0001") return { error: translateDbMessage(error.message, locale) };
    console.error(`[cancelar boleto] ${error.code}: ${error.message}`);
    return { error: t.tickets.cancelFailed };
  }

  sendLater(() => buildCancelledMails(supabase, [code]));
  // Se liberó un lugar: aviso a la lista de espera del evento (el boleto cancelado sigue siendo visible para su dueño).
  const { data: ticket } = await supabase.from("tickets").select("event_id").eq("code", code).maybeSingle();
  if (ticket) notifyWaitlistLater(ticket.event_id);

  revalidatePublicPath("/mis-boletos");
  revalidatePath("/admin", "layout");
  return {};
}

export type TransferState = { error?: string; code?: string; to?: string } | undefined;

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

/**
 * Transfiere un boleto sin usar a otra cuenta. Las reglas (dueño, ventana, máximo por cuenta,
 * un boleto por documento) viven en public.transfer_my_ticket. El boleto recibe un código nuevo.
 */
export async function transferMyTicket(_prev: TransferState, fd: FormData): Promise<TransferState> {
  const { locale, t } = await getRequestDictionary();
  const user = await getSessionUser();
  if (!user) return { error: t.common.signInAgain };

  const code = text(fd, "code").toUpperCase();
  const email = text(fd, "email").toLowerCase();
  const name = text(fd, "name").replace(/\s+/g, " ");
  const doc = text(fd, "doc").toUpperCase();
  if (!CODE_RE.test(code)) return { error: t.common.invalidRequest };
  if (!EMAIL_RE.test(email) || email.length > 254) return { error: t.tickets.transferEmailError };
  if (!name || name.length > 120) return { error: t.tickets.transferNameError };
  if (!DOC_RE.test(doc)) return { error: t.tickets.transferDocError(t.common.docHint) };

  const supabase = await createClient();
  // La constancia para quien transfiere se arma antes: después ya no puede leer el boleto.
  const sentMail = await prepareTransferSentMail(supabase, code, name).catch(() => null);

  const { data, error } = await supabase.rpc("transfer_my_ticket", { p_code: code, p_email: email, p_name: name, p_doc: doc });
  if (error) {
    if (error.code === "P0001") return { error: translateDbMessage(error.message, locale) };
    console.error(`[transferir boleto] ${error.code}: ${error.message}`);
    return { error: t.tickets.transferFailed };
  }
  // null: no hay cuenta activa con ese correo o el documento ya tiene boleto para el evento. La base no
  // dice cuál (ni lo informa como error) para no revelar datos de terceros; ver abuse_strikes en supabase/schema.sql.
  if (!data) return { error: t.tickets.transferRejected };
  const newCode = data;

  sendLater(async () => {
    const mails = sentMail ? [sentMail] : [];
    // El boleto ahora es de otra cuenta: solo la clave secreta puede leerlo para enviarle su QR.
    if (process.env.SUPABASE_SECRET_KEY) {
      mails.push(...(await buildIssuedMails(createAdminClient(), [newCode], { transferredFrom: user.name })));
    } else {
      console.warn("[transferir boleto] Falta SUPABASE_SECRET_KEY: no se envió el correo a quien recibe (ya ve el boleto en su cuenta).");
    }
    return mails;
  });

  // Sin revalidatePath: la página se refresca al cerrar el diálogo, para que se vea la confirmación
  // (si se refrescara ya, el boleto desaparecería con el diálogo abierto).
  return { code: newCode, to: email };
}
