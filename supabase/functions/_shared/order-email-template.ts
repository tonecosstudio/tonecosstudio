import { escapeHtml } from "./email.ts";

export interface OrderEmail {
  title: string;
  message: string;
  /** Vazio: e-mail sem botão. */
  button: string;
  url: string;
}

/** Mesmo desenho de supabase/templates/confirmation.html. */
export function renderOrderEmail({ title, message, button, url }: OrderEmail): string {
  const [heading, text, label, link] = [title, message, button, url].map(escapeHtml);
  // Sem texto de botão, o e-mail só informa.
  const action = !label ? "" : `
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
        <tr><td bgcolor="#ffc81a" style="background-color:#ffc81a;padding:26px 36px;">
          <span style="font-family:'Arial Black',Impact,Arial,sans-serif;font-size:28px;line-height:32px;font-weight:900;color:#14163b;">TONART STUDIO</span>
        </td></tr>
        <tr><td style="padding:36px;">
          <h1 style="font-family:'Arial Black',Impact,Arial,sans-serif;font-size:30px;line-height:36px;font-style:italic;font-weight:900;color:#14163b;margin:0 0 16px;">${heading}</h1>
          <p style="font-size:16px;line-height:26px;color:#3b3e63;margin:0;">${text}</p>${action}
        </td></tr>
        <tr><td bgcolor="#14163b" style="background-color:#14163b;padding:22px 36px;">
          <p style="font-size:13px;line-height:21px;color:#d5d9ea;margin:0;">Estatuetas colecionáveis sob encomenda. <a href="https://www.instagram.com/tonecosstudios/" style="color:#ffc81a;">@tonecosstudios</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}
