"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { sendMail } from "@/lib/mail/send";
import { buildCancelledMails } from "@/lib/mail/tickets";
import { createClient } from "@/lib/supabase/server";

/** El cliente cancela uno de sus boletos sin usar. Las reglas viven en public.cancel_my_ticket. */
export async function cancelMyTicket(code: string): Promise<{ error?: string }> {
  if (!(await getSessionUser())) return { error: "Inicia sesión de nuevo." };
  if (typeof code !== "string" || !/^[A-Z0-9-]{1,40}$/.test(code)) return { error: "Solicitud inválida." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_my_ticket", { p_code: code });
  if (error) {
    if (error.code === "P0001") return { error: error.message };
    console.error(`[cancelar boleto] ${error.code}: ${error.message}`);
    return { error: "No se pudo cancelar el boleto. Intenta de nuevo." };
  }

  const mails = await buildCancelledMails(supabase, [code]);
  after(() => Promise.all(mails.map(sendMail)));

  revalidatePath("/mis-boletos");
  revalidatePath("/admin", "layout");
  return {};
}
