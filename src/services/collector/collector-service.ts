import { supabase } from "@/integrations/supabase/client";
import { LOCAL_SUPABASE_FALLBACK } from "@/config/supabase-environment";
import { assertTonecosCommercialEnabled } from "@/config/tonecos-commercial-authority";
import type { ProductionStage } from "@/types/production";
import type { CollectionPaymentMode } from "./collection-payment";

/**
 * Peças do colecionador, registro de compras antigas e pedidos de coleção.
 * Toda leitura e escrita passa pelas RPCs da migration
 * `20261222180000_tonart_collector_pieces_and_requests.sql`: o cliente só
 * envia pedidos de registro, e a peça só conta depois que o admin confirma.
 */
export type ContactChannel = "whatsapp" | "instagram" | "email" | "other";

export type CollectorPiece = {
  id: string;
  title: string;
  modelSlug: string | null;
  priceBrl: number | null;
  receivedOn: string | null;
  origin: "before_site" | "order" | "collection";
  /** Foto usada só pela conta de exemplo do ambiente local. */
  exampleImage?: string;
};
export type ClaimItem = {
  id: string;
  title: string;
  modelSlug: string | null;
  approxYear: number | null;
  decision: "pending" | "confirmed" | "rejected";
};
export type PieceClaim = {
  id: string;
  status: "pending" | "answered";
  createdAt: string;
  contactChannel: ContactChannel;
  contactValue: string;
  note: string | null;
  reply: string | null;
  items: ClaimItem[];
};
export type CollectionRequest = {
  id: string;
  /** Ausente nos pedidos feitos antes do calendário de coleções. */
  collectionId?: string | null;
  collectionName: string;
  pieces: number;
  paymentMode: CollectionPaymentMode;
  shownTotal: number;
  status: "new" | "answered";
  createdAt: string;
};
export type CollectorCardData = {
  pieces: CollectorPiece[];
  claims: PieceClaim[];
  requests: CollectionRequest[];
};
export type AdminCustomer = {
  customerName: string | null;
  customerEmail: string;
};
export type AdminInbox = {
  claims: Array<PieceClaim & AdminCustomer>;
  requests: Array<CollectionRequest & AdminCustomer>;
};
export type NewClaimItem = Pick<
  ClaimItem,
  "title" | "modelSlug" | "approxYear"
>;
export type ClaimDecision = {
  itemId: string;
  decision: "confirmed" | "rejected";
  priceBrl: number | null;
  receivedOn: string | null;
};

type RpcClient = {
  rpc(
    name: string,
    args?: Record<string, unknown>,
  ): PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

async function call<T>(
  name: string,
  args?: Record<string, unknown>,
): Promise<T> {
  assertTonecosCommercialEnabled();
  const { data, error } = await (supabase as unknown as RpcClient).rpc(
    name,
    args,
  );
  if (error) throw new Error(error.message);
  return data as T;
}

/** Conta de exemplo do ambiente local; some do build de produção. */
const example: (CollectorCardData & { nextId: number }) | null = import.meta.env
  .DEV
  ? {
      nextId: 1,
      pieces: (
        [
          ["Kratos", 315, "2021-06-10", "kratos"],
          ["Sauron", 380, "2022-04-18", "sauron"],
          ["Mulher-Hulk", 250, "2023-03-09", "mulher-hulk"],
          ["Hulk gigante", 880, "2024-08-21", "hulk"],
          ["O Senhor dos Anéis", 640, "2025-11-14", "lotr"],
          ["Flash", null, null, "flash"],
        ] as const
      ).map(([title, priceBrl, receivedOn, photo], index) => ({
        id: `exemplo-${index}`,
        title,
        modelSlug: null,
        priceBrl,
        receivedOn,
        exampleImage: `/home-rank/${photo}.webp`,
        origin: "before_site" as const,
      })),
      claims: [
        {
          id: "registro-exemplo",
          status: "pending",
          createdAt: new Date(Date.now() - 86_400_000).toISOString(),
          contactChannel: "instagram",
          contactValue: "@marina.coleciona",
          note: "Comprei as duas juntas em um evento.",
          reply: null,
          items: [
            {
              id: "item-a",
              title: "Coringa",
              modelSlug: null,
              approxYear: 2020,
              decision: "pending",
            },
            {
              id: "item-b",
              title: "Darth Vader",
              modelSlug: null,
              approxYear: null,
              decision: "pending",
            },
          ],
        },
      ],
      requests: [],
    }
  : null;

function localExample() {
  return LOCAL_SUPABASE_FALLBACK ? example : null;
}

export async function getMyCollectorCard(): Promise<CollectorCardData> {
  const local = localExample();
  if (local) return structuredClone(local);
  return call<CollectorCardData>("get_my_collector_card");
}

export async function submitPieceClaim(input: {
  contactChannel: ContactChannel;
  contactValue: string;
  note: string;
  items: NewClaimItem[];
}): Promise<void> {
  const local = localExample();
  if (local) {
    local.claims.unshift({
      id: `registro-${local.nextId++}`,
      status: "pending",
      createdAt: new Date().toISOString(),
      contactChannel: input.contactChannel,
      contactValue: input.contactValue,
      note: input.note || null,
      reply: null,
      items: input.items.map((item) => ({
        ...item,
        id: `item-${local.nextId++}`,
        decision: "pending",
      })),
    });
    return;
  }
  await call("submit_piece_claim", {
    p_contact_channel: input.contactChannel,
    p_contact_value: input.contactValue,
    p_note: input.note || null,
    p_items: input.items,
  });
}

export async function submitCollectionRequest(input: {
  collectionId?: string;
  collectionName: string;
  pieces: number;
  paymentMode: CollectionPaymentMode;
  shownTotal: number;
}): Promise<void> {
  const local = localExample();
  if (local) {
    local.requests.unshift({
      ...input,
      id: `pedido-${local.nextId++}`,
      status: "new",
      createdAt: new Date().toISOString(),
    });
    return;
  }
  await call("submit_collection_request", {
    p_collection_name: input.collectionName,
    p_pieces: input.pieces,
    p_payment_mode: input.paymentMode,
    p_shown_total: input.shownTotal,
  });
}

export type OrderProgress = {
  quoteId: string;
  stage: ProductionStage;
  trackingCode: string | null;
  trackingCarrier: string | null;
};
/** Etapa e rastreio dos próprios pedidos. */
export const getMyOrderProgress = () =>
  call<OrderProgress[]>("get_my_order_progress");

export const exampleCollectorPieces = (): CollectorPiece[] =>
  structuredClone(localExample()?.pieces ?? []);

/** Peça entregue pelo painel de exemplo entra na estante de exemplo. */
export function addExamplePiece(
  title: string,
  priceBrl: number | null,
  origin: "order" | "collection" = "order",
) {
  const local = localExample();
  local?.pieces.push({
    id: `peca-${local.nextId++}`,
    title,
    modelSlug: null,
    priceBrl,
    receivedOn: new Date().toISOString().slice(0, 10),
    origin,
  });
}

export async function getAdminCollectorInbox(): Promise<AdminInbox> {
  const local = localExample();
  if (local) {
    const customer = {
      customerName: "Marina Oliveira",
      customerEmail: "marina.oliveira@tonart.local",
    };
    return {
      claims: local.claims.map((claim) => ({ ...claim, ...customer })),
      requests: local.requests.map((request) => ({ ...request, ...customer })),
    };
  }
  return call<AdminInbox>("admin_collector_inbox");
}

export async function reviewPieceClaim(input: {
  claimId: string;
  reply: string;
  decisions: ClaimDecision[];
}): Promise<void> {
  const local = localExample();
  if (local) {
    const claim = local.claims.find((item) => item.id === input.claimId);
    if (!claim) throw new Error("PIECE_CLAIM_NOT_FOUND");
    claim.status = "answered";
    claim.reply = input.reply || null;
    for (const item of claim.items) {
      const decision = input.decisions.find(
        (entry) => entry.itemId === item.id,
      );
      if (!decision) continue;
      item.decision = decision.decision;
      if (decision.decision === "confirmed") {
        local.pieces.push({
          id: `peca-${local.nextId++}`,
          title: item.title,
          modelSlug: item.modelSlug,
          priceBrl: decision.priceBrl,
          receivedOn: decision.receivedOn,
          origin: "before_site",
        });
      }
    }
    return;
  }
  await call("admin_review_piece_claim", {
    p_claim_id: input.claimId,
    p_reply: input.reply || null,
    p_decisions: input.decisions,
  });
}

export async function answerCollectionRequest(
  requestId: string,
): Promise<void> {
  const local = localExample();
  if (local) {
    const request = local.requests.find((item) => item.id === requestId);
    if (request) request.status = "answered";
    return;
  }
  await call("admin_answer_collection_request", { p_request_id: requestId });
}

export async function saveSiteSettings(
  values: Record<string, string>,
): Promise<void> {
  if (localExample()) {
    throw new Error("Na prévia local as regras não são gravadas.");
  }
  await call("admin_upsert_system_settings", { p_updates: values });
}

const MESSAGES: Record<string, string> = {
  PIECE_CLAIM_LIMIT:
    "Você já tem registros em análise. Espere a resposta antes de enviar outro.",
  COLLECTION_REQUEST_EXISTS:
    "Você já pediu esta coleção. Vamos responder pelo contato da sua conta.",
  COLLECTION_CLOSED: "Esta coleção não está recebendo assinaturas agora.",
  COLLECTION_FULL: "As vagas desta coleção acabaram.",
  PIECE_CLAIM_ALREADY_ANSWERED: "Este registro já foi respondido.",
};
export function collectorErrorText(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  const known = Object.keys(MESSAGES).find((key) => message.includes(key));
  if (known) return MESSAGES[known];
  if (message.startsWith("Na prévia")) return message;
  return "Não foi possível concluir. Verifique sua conexão e tente de novo.";
}
