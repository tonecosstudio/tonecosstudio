import { commercialQuoteErrorText } from "@/pages/commercial/commercial-quote-error-text";
import { tonecosCoinsErrorText } from "@/services/coins/tonecos-coins-error-text";

const MESSAGES: Record<string, string> = {
  DESK_MIGRATION_MISSING:
    "Esta função depende da atualização do banco, que está pronta mas ainda não foi aplicada.",
  "Failed to send a request to the Edge Function":
    "O servidor não aceitou esta ação. Confira sua internet. Na versão de teste, ela só funciona com o endereço liberado no Supabase.",
  ORDER_NOT_PAID: "Este pedido ainda não tem pagamento confirmado.",
  ORDER_BALANCE_OPEN: "Falta receber o restante antes de enviar.",
  VOUCHER_NOT_FOUND:
    "O comprovante não abriu. Tente de novo ou peça outro ao cliente.",
  CATALOG_MODEL_NOT_FOUND: "Esse modelo não está mais no catálogo.",
  COLLECTION_NAME_TAKEN: "Já existe uma coleção com esse nome.",
  COLLECTION_HAS_SUBSCRIBERS:
    "Esta coleção já tem assinantes, então não pode voltar a rascunho nem ser apagada.",
  COLLECTION_ITEM_IN_USE:
    "Um personagem que já tem assinante esperando não pode sair, e o que entrou em produção não pode ser trocado.",
  COLLECTION_FULL: "O limite de assinantes desta coleção já foi atingido.",
  COLLECTION_SCHEDULE_INVALID:
    "Confira o calendário: cada peça precisa de um mês só dela.",
  COLLECTION_DELIVERY_UNPAID: "Há peça sem pagamento confirmado na seleção.",
  COLLECTION_ITEM_UNDEFINED:
    "Defina o personagem deste mês antes de começar a produção.",
  COLLECTION_SHIPPING_INVALID: "Confira o frete por peça.",
  REFUND_AMOUNT_INVALID: "O valor não pode passar do que o cliente pagou.",
  COLLECTION_DELIVERY_INVALID: "Confira o código de rastreio.",
  CASHBACK_ORDER_NOT_DELIVERED:
    "O cashback entra depois que o pedido está pago por inteiro e marcado como entregue.",
  CASHBACK_PERCENT_INVALID:
    "O percentual de cashback mudou nas regras. Recarregue a página e tente de novo.",
  CASHBACK_AMOUNT_INVALID: "O valor pago neste pedido não gera nenhum Coin.",
  PAST_ORDER_DATE_FUTURE: "A data do pedido não pode ser no futuro.",
  PAST_SALES_CUSTOMER_MISSING: "Há pedido sem cliente nesse arquivo.",
  PAST_SALES_FILE_INVALID: "Esse arquivo não é uma lista de vendas antigas.",
  CATALOG_FEATURED_LIMIT: "Escolha no máximo 12 destaques.",
};
export function deskErrorText(
  error: unknown,
  area: "order" | "coins" = "order",
): string {
  const message = error instanceof Error ? error.message : "";
  const known = Object.keys(MESSAGES).find((key) => message.includes(key));
  if (known) return MESSAGES[known];
  if (message.startsWith("Confira: ")) return message.slice(9);
  return area === "coins"
    ? tonecosCoinsErrorText(error, "admin")
    : commercialQuoteErrorText(error, "admin");
}
