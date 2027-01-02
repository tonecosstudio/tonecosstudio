import { escapeHtml } from "./email.ts";

/** Montado pelo banco na hora do envio (`order_email_details`). Campo vazio não aparece. */
export interface OrderEmailDetails {
  replyTo?: string | null;
  card?: {
    image?: string | null;
    title?: string | null;
    text?: string | null;
  } | null;
  progress?: { done: number; total: number; text: string } | null;
  rows?: Array<[string, string | null]> | null;
}

export interface OrderEmail {
  title: string;
  message: string;
  /** Vazio: e-mail sem botão. */
  button: string;
  url: string;
  details?: OrderEmailDetails | null;
}

export const CONTACT_EMAIL = "tonecosstudio@gmail.com";

/** Só foto do catálogo da própria loja entra no e-mail. */
function coverUrl(key: string | null | undefined, page: string): string {
  return key &&
    /^media\/[\w./-]+\.(webp|jpe?g|png)$/.test(key) &&
    !key.includes("..")
    ? new URL(`/catalogo-api/${key}`, page).href
    : "";
}

function cardHtml(card: OrderEmailDetails["card"], page: string): string {
  if (!card?.title) return "";
  const image = escapeHtml(coverUrl(card.image, page));
  const title = escapeHtml(card.title);
  const photo =
    image &&
    `<td width="96" valign="top" style="width:96px;padding:12px 0 12px 12px;"><img src="${image}" width="96" alt="${title}" style="display:block;width:96px;height:auto;border:0;border-radius:8px;"></td>`;
  const text = card.text
    ? `<p style="font-size:14px;line-height:21px;color:#3b3e63;margin:4px 0 0;">${escapeHtml(card.text)}</p>`
    : "";
  return `
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:24px;background-color:#eff2f9;border-radius:12px;"><tr>${photo}<td valign="middle" style="padding:16px;">
            <p style="font-size:17px;line-height:23px;font-weight:700;color:#14163b;margin:0;">${title}</p>${text}
          </td></tr></table>`;
}

function progressHtml(progress: OrderEmailDetails["progress"]): string {
  if (!progress || !(progress.total > 0)) return "";
  const done = Math.min(
    100,
    Math.max(0, Math.round((progress.done / progress.total) * 100)),
  );
  const bar = (width: number, color: string) =>
    width
      ? `<td width="${width}%" height="10" bgcolor="${color}" style="width:${width}%;height:10px;background-color:${color};font-size:0;line-height:0;">&nbsp;</td>`
      : "";
  return `
          <p style="font-size:14px;line-height:21px;font-weight:700;color:#14163b;margin:24px 0 8px;">${escapeHtml(progress.text)}</p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-radius:5px;overflow:hidden;"><tr>${bar(done, "#ffc81a")}${bar(100 - done, "#d5d9ea")}</tr></table>`;
}

function rowsHtml(rows: OrderEmailDetails["rows"]): string {
  const filled = (rows ?? []).filter(([, value]) => value);
  if (!filled.length) return "";
  const cell =
    "padding:11px 0;border-bottom:1px solid #d5d9ea;font-size:15px;line-height:22px;";
  return `
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:16px;">${filled
            .map(
              ([label, value]) => `
            <tr><td width="40%" valign="top" style="${cell}padding-right:12px;color:#3b3e63;">${escapeHtml(label)}</td><td valign="top" style="${cell}font-weight:700;color:#14163b;word-break:break-word;">${escapeHtml(String(value))}</td></tr>`,
            )
            .join("")}
          </table>`;
}

/** Mesmo desenho de supabase/templates/confirmation.html. */
export function renderOrderEmail({
  title,
  message,
  button,
  url,
  details,
}: OrderEmail): string {
  const [heading, text, label, link] = [title, message, button, url].map(
    escapeHtml,
  );
  const facts = details
    ? cardHtml(details.card, url) +
      progressHtml(details.progress) +
      rowsHtml(details.rows)
    : "";
  // Sem texto de botão, o e-mail só informa.
  const action = !label
    ? ""
    : `
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-top:28px;"><tr><td bgcolor="#14163b" style="background-color:#14163b;border-radius:8px;">
            <a href="${link}" style="display:inline-block;padding:16px 28px;color:#ffffff;text-decoration:none;font-size:16px;line-height:22px;font-weight:700;">${label}</a>
          </td></tr></table>`;
  return `<!doctype html>
<html lang="pt-BR">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${heading}</title></head>
<body style="margin:0;padding:0;background-color:#eff2f9;font-family:Verdana,Arial,Helvetica,sans-serif;color:#14163b;">
  <div style="display:none;max-height:0;overflow:hidden;">${text}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#eff2f9;">
    <tr><td align="center" style="padding:32px 16px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#ffffff;border-radius:14px;overflow:hidden;">
        <tr><td bgcolor="#ffc81a" style="background-color:#ffc81a;padding:24px 28px;">
          <span style="font-family:'Arial Black',Impact,Arial,sans-serif;font-size:26px;line-height:30px;font-weight:900;color:#14163b;">TONART STUDIO</span>
        </td></tr>
        <tr><td style="padding:30px 28px 34px;">
          <h1 style="font-family:'Arial Black',Impact,Arial,sans-serif;font-size:26px;line-height:32px;font-style:italic;font-weight:900;color:#14163b;margin:0 0 14px;">${heading}</h1>
          <p style="font-size:16px;line-height:26px;color:#3b3e63;margin:0;">${text}</p>${facts}${action}
        </td></tr>
        <tr><td bgcolor="#14163b" style="background-color:#14163b;padding:22px 28px;">
          <p style="font-size:13px;line-height:21px;color:#d5d9ea;margin:0;">Estatuetas colecionáveis sob encomenda, feitas em Salvador/BA.<br>Dúvidas: <a href="mailto:${CONTACT_EMAIL}" style="color:#ffc81a;">${CONTACT_EMAIL}</a> ou <a href="https://www.instagram.com/tonecosstudios/" style="color:#ffc81a;">@tonecosstudios</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}
