/**
 * Como o cliente voltou do link de confirmação. O Supabase manda `code` quando
 * confirmou e `error_code` quando não; no mesmo navegador do cadastro o `code`
 * já vira login, e em outro aparelho a pessoa só precisa entrar com a senha.
 */
export function emailLinkReturn(
  search: string,
  hash = "",
): "confirmed" | "used" | null {
  const params = [
    new URLSearchParams(search),
    new URLSearchParams(hash.replace(/^#/, "")),
  ];
  if (params.some((item) => item.has("error_code") || item.has("error")))
    return "used";
  return params[0].has("code") ? "confirmed" : null;
}

export const EMAIL_LINK_TEXT = {
  confirmed: "E-mail confirmado. Agora é só entrar com sua senha.",
  used: "Esse link já foi usado ou venceu. Tente entrar com sua senha; se o e-mail ainda não estiver confirmado, você pode pedir outro link.",
} as const;
