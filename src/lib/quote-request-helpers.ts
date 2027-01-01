import { CONTACT } from "@/config/constants";
import { buildSafeMailtoHref } from "@/lib/security/safe-open";
import type { PublicCatalogModel } from "@/services/catalog/public-catalog-gateway";
import type { getMyTonecosProfile } from "@/services/customer/tonecos-account-service";

type CustomerProfile = Awaited<ReturnType<typeof getMyTonecosProfile>>;

export function quotePhone(phone: string | null): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  return /^(?:55)?[1-9][0-9]{9,10}$/.test(digits) ? digits : "";
}

export function savedQuotePostalCode(profile: CustomerProfile): string {
  const address = profile.delivery_address;
  if (!address || typeof address !== "object" || Array.isArray(address))
    return "";
  const code = address.zipCode;
  return typeof code === "string" && /^[0-9]{8}$/.test(code) ? code : "";
}

/** Public email contact uses the existing studio inbox, not an anonymous Supabase write. */
export function guestQuoteEmailDraft(
  models: readonly PublicCatalogModel[],
  size = "",
): { href: string; body: string; prefilled: boolean } | null {
  const recipient = buildSafeMailtoHref(CONTACT.CONTACT_EMAIL);
  if (!recipient) return null;
  const references = models.map((model, index) => {
    const name = model.name.replace(/[\r\n]+/g, " ").slice(0, 100);
    const code = model.code.replace(/[\r\n]+/g, " ").slice(0, 80);
    return `${index + 1}. ${name} — código ${code}`;
  });
  const body = [
    "Olá, TONART Studio! Quero solicitar um orçamento sem cadastro.",
    "",
    "Modelos selecionados:",
    ...(references.length
      ? references
      : ["Gostaria de ajuda para escolher os modelos."]),
    "",
    `Tamanho desejado (escala ou altura em cm): ${size}`.trim(),
    "Acabamento:",
    "CEP para estimativa de entrega:",
    "Observações:",
    "",
    "Podem informar disponibilidade, valor e prazo? Nenhum pagamento está autorizado por este contato.",
  ].join("\n");
  const href =
    recipient +
    "?subject=" +
    encodeURIComponent("Orçamento TONART Studio — consulta por e-mail") +
    "&body=" +
    encodeURIComponent(body);
  // Keep every model in the copyable body even when mailto URLs become too long.
  const prefilled = href.length <= 7000;
  return { href: prefilled ? href : recipient, body, prefilled };
}
