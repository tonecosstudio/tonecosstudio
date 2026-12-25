import { listTonartAdminProfiles } from "@/services/admin/overview/tonart-admin-profiles-service";
import {
  getTonartAdminOverview,
  type TonartAdminCoinEntry,
} from "@/services/admin/overview/tonart-admin-workspace-service";
import type { TonecosDeliveryAddress } from "@/services/customer/tonecos-account-service";
import type { DeskCustomer } from "./customers";
import { deskExample } from "./desk-example";
import { deskRpc } from "./desk-service";
import { isDeskExample } from "./example-mode";

const missing = (error: unknown) =>
  error instanceof Error && error.message === "DESK_MIGRATION_MISSING";
const PROFILE_PAGE = 100;
const PROFILE_LIMIT = 2000;

/** Todos os clientes. Sem a leitura nova no banco, vêm sem Coins, rank e cidade. */
export async function loadDeskCustomers(): Promise<{
  complete: boolean;
  customers: DeskCustomer[];
}> {
  if (isDeskExample())
    return {
      complete: true,
      customers: structuredClone(deskExample().customers),
    };
  try {
    return {
      complete: true,
      customers: await deskRpc<DeskCustomer[]>("admin_customers"),
    };
  } catch (error) {
    if (!missing(error)) throw error;
  }
  const customers: DeskCustomer[] = [];
  for (let offset = 0; offset < PROFILE_LIMIT; offset += PROFILE_PAGE) {
    const page = await listTonartAdminProfiles({ limit: PROFILE_PAGE, offset });
    customers.push(
      ...page.rows.map((row) => ({
        id: row.id,
        email: row.email,
        name: row.fullName,
        phone: row.whatsapp ?? row.phone,
        city: null,
        state: null,
        createdAt: row.createdAt,
        lastSeenAt: null,
        isAdmin: row.isAdmin,
        note: null,
        piecePrices: null,
        coins: null,
      })),
    );
    if (offset + PROFILE_PAGE >= page.total) break;
  }
  return { complete: false, customers };
}

export type CustomerFile = {
  phone: string | null;
  address: TonecosDeliveryAddress | null;
  channel: "email" | "whatsapp" | "phone" | null;
  coins: NonNullable<DeskCustomer["coins"]>;
};
type Detail = {
  phone: string | null;
  whatsapp: string | null;
  deliveryAddress: TonecosDeliveryAddress | null;
  preferredContactChannel: CustomerFile["channel"];
};
type Balance = {
  balance: number;
  total_earned: number;
  total_spent: number;
  next_expiry_at: string | null;
};

/** Endereço, contato e saldo de um cliente só, lidos ao abrir a ficha. */
export async function loadCustomerFile(id: string): Promise<CustomerFile> {
  if (isDeskExample()) {
    const customer = deskExample().customers.find((item) => item.id === id)!;
    return {
      phone: customer.phone,
      address: customer.city
        ? {
            street: "Rua das Palmeiras",
            number: "120",
            complement: "Apto 42",
            neighborhood: "Centro",
            city: customer.city,
            state: customer.state!,
            zipCode: "01401000",
            country: "BR",
          }
        : null,
      channel: "whatsapp",
      coins: customer.coins!,
    };
  }
  const [detail, coins] = await Promise.all([
    deskRpc<Detail>("tonart_admin_profile_detail", { p_user_id: id }),
    deskRpc<Balance>("tonart_admin_customer_coins_balance", { p_user_id: id }),
  ]);
  return {
    phone: detail.whatsapp ?? detail.phone,
    address: detail.deliveryAddress,
    channel: detail.preferredContactChannel,
    coins: {
      balance: coins.balance,
      earned: coins.total_earned,
      spent: coins.total_spent,
      nextExpiryAt: coins.next_expiry_at,
      expiring: 0,
    },
  };
}

export async function saveCustomerNote(
  id: string,
  note: string,
): Promise<void> {
  if (isDeskExample()) {
    deskExample().customers.find((item) => item.id === id)!.note =
      note.trim() || null;
    return;
  }
  await deskRpc("admin_set_customer_note", { p_user_id: id, p_note: note });
}

export type CoinEntry = TonartAdminCoinEntry & {
  expiresAt: string | null;
  reversed: boolean;
};
export type CoinLedger = {
  complete: boolean;
  total: number;
  rows: CoinEntry[];
};
export const LEDGER_PAGE = 50;

/** Extrato inteiro ou de um cliente. Sem a leitura nova, só os 25 lançamentos mais novos da loja. */
export async function loadCoinLedger(
  userId: string | null,
  limit = LEDGER_PAGE,
): Promise<CoinLedger> {
  const own = (rows: TonartAdminCoinEntry[]) => {
    const reversed = new Set(rows.map((row) => row.reversesEntryId));
    return rows
      .filter((row) => userId === null || row.userId === userId)
      .map((row) => ({
        ...row,
        expiresAt: null,
        reversed: reversed.has(row.id),
      }));
  };
  if (isDeskExample()) {
    const rows = own(structuredClone(deskExample().ledger));
    return { complete: true, total: rows.length, rows: rows.slice(0, limit) };
  }
  try {
    // O banco entrega no máximo 100 por vez.
    const pages = Array.from(
      { length: Math.ceil(limit / 100) },
      (_, page) => page * 100,
    );
    const parts = await Promise.all(
      pages.map((offset) =>
        deskRpc<{ total: number; rows: CoinEntry[] }>("admin_coin_ledger", {
          p_user_id: userId,
          p_limit: Math.min(100, limit - offset),
          p_offset: offset,
        }),
      ),
    );
    return {
      complete: true,
      total: parts[0].total,
      rows: parts.flatMap((part) => part.rows),
    };
  } catch (error) {
    if (!missing(error)) throw error;
    const rows = own((await getTonartAdminOverview()).recentCoinEntries);
    return { complete: false, total: rows.length, rows };
  }
}
