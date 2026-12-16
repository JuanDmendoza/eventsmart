import "server-only";

import { getDictionary, localizePath, type Locale } from "@/lib/i18n";
import { appUrl } from "./send";

/* Plantillas HTML de los correos. Estilos en línea: los clientes de correo ignoran <style>. */

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const BRAND = "#2563eb";
const INK = "#0f172a";
const MUTED = "#64748b";

/** Enlace absoluto a una página pública en el idioma del destinatario. */
export const localeUrl = (locale: Locale, path: string) => appUrl(localizePath(locale, path));

/** Marco común: logo, contenido y pie. `body` ya debe venir escapado. */
export function layout(title: string, body: string, locale: Locale = "es") {
  const m = getDictionary(locale).mail;
  return `<!doctype html>
<html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;background:#f1f5f9;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:${INK}">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0">
        <tr><td style="background:${BRAND};padding:18px 24px;color:#ffffff;font-size:18px;font-weight:800;letter-spacing:.04em">EVENTSMART</td></tr>
        <tr><td style="padding:24px">${body}</td></tr>
        <tr><td style="padding:16px 24px;border-top:1px solid #e2e8f0;font-size:11px;color:${MUTED}">
          ${esc(m.footer)} <a href="${localeUrl(locale, "/contacto")}" style="color:${BRAND}">${esc(m.contact)}</a>.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

export const heading = (text: string) => `<h1 style="margin:0 0 8px;font-size:22px;font-weight:800;color:${INK}">${esc(text)}</h1>`;
export const paragraph = (html: string) => `<p style="margin:0 0 14px;font-size:14px;line-height:1.55;color:${MUTED}">${html}</p>`;

export const button = (href: string, label: string) =>
  `<p style="margin:20px 0 4px"><a href="${href}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 20px;border-radius:10px">${esc(label)}</a></p>`;

/** Tarjeta de un boleto. `qrCid`: id de la imagen adjunta en línea con el QR (opcional). */
export function ticketBlock(
  t: { code: string; holder: string; pass: string; zone: string; price?: string | null; qrCid?: string },
  locale: Locale = "es",
) {
  const m = getDictionary(locale).mail;
  const rows: [string, string][] = [
    [m.holder, t.holder],
    [m.pass, t.pass],
    [m.zone, t.zone],
    [m.code, t.code],
  ];
  if (t.price) rows.push([m.price, t.price]);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 12px;border:1px solid #e2e8f0;border-radius:12px">
  <tr>
    <td style="padding:14px 16px;vertical-align:top">
      ${rows
        .map(
          ([k, v]) =>
            `<div style="font-size:10px;font-weight:800;letter-spacing:.08em;color:${MUTED};text-transform:uppercase">${esc(k)}</div><div style="margin:0 0 8px;font-size:14px;font-weight:700;color:${INK}">${esc(v)}</div>`,
        )
        .join("")}
    </td>
    ${t.qrCid ? `<td width="150" style="padding:14px 16px 14px 0;vertical-align:middle" align="right"><img src="cid:${t.qrCid}" width="140" height="140" alt="${esc(m.qrAlt(t.code))}" style="display:block;border:0"></td>` : ""}
  </tr>
</table>`;
}
