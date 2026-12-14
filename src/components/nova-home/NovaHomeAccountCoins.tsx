import { levelForPiecesReceived } from "@/hooks/useCoinsRules";
import type {
  CoinsRules,
  CommercialRulesSource,
} from "@/services/coins/coins-rules-service";
import type { AccountView } from "@/services/account/tonart-account-view";
import { FallbackNotice } from "@/components/arcade/FallbackNotice";

/**
 * Coins da Minha Conta: saldo, extrato e a regra do teto de 40%.
 *
 * O extrato itemizado está vazio no exemplo — nenhuma movimentação veio
 * no briefing, e movimentação não se inventa. Na conta real, o extrato
 * vem da razão de Coins (cada ganho e cada uso, com data e motivo). As
 * regras (cashback, teto) vêm do serviço de Coins (banco primeiro,
 * fallback local com aviso).
 */
export function NovaHomeAccountCoins({
  account,
  rules,
  source,
}: {
  account: AccountView;
  rules?: CoinsRules;
  source?: CommercialRulesSource;
}) {
  const piecesReceived = account.piecesReceived;
  const level =
    rules && piecesReceived !== null
      ? levelForPiecesReceived(piecesReceived, rules)
      : undefined;
  const usageCapPercent = rules ? rules.usageCapPercent : 40;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <article className="border-2 border-[#f5b90d] bg-[#14110a] px-5 py-5 shadow-[8px_8px_0_rgba(245,185,13,0.14)]">
        <h3
          className="text-[11px] leading-[2] text-[#ffd94d] [text-shadow:2px_2px_0_#000]"
          style={{ fontFamily: "'Press Start 2P', monospace" }}
        >
          ▸ Saldo de Coins
        </h3>
        <p className="mt-4 text-[40px] font-bold leading-none text-[#f7f1de]">
          {account.coinsBalance.toLocaleString("pt-BR")}{" "}
          <span className="text-[20px] text-[#ffd94d]">Coins</span>
        </p>
        <p className="mt-2 text-[15px] leading-[1.55] text-[#b3a888]">
          1 Coin = R$ 1 de desconto na próxima peça. Cashback atual de{" "}
          <b className="font-bold text-[#ffd94d]">
            {level
              ? `${level.cashbackPercent}%`
              : piecesReceived === null
                ? "a confirmar"
                : "7%"}{" "}
            por pedido
          </b>{" "}
          — nível{" "}
          {level
            ? level.name
            : piecesReceived === null
              ? "a confirmar"
              : "Guardião"}
          .
          {account.coinsTotalEarned !== null &&
            account.coinsTotalSpent !== null && (
              <>
                {" "}
                Total ganho: {account.coinsTotalEarned.toLocaleString(
                  "pt-BR",
                )}{" "}
                Coins · total usado:{" "}
                {account.coinsTotalSpent.toLocaleString("pt-BR")} Coins.
              </>
            )}
        </p>
        {(account.coinsNextExpiryAt || account.coinsTotalExpired > 0) && (
          <p className="mt-2 text-[15px] leading-[1.55] text-[#b3a888]">
            {account.coinsNextExpiryAt && (
              <>
                Bônus vencem a partir de{" "}
                <b className="font-bold text-[#ffd94d]">
                  {new Date(account.coinsNextExpiryAt).toLocaleDateString(
                    "pt-BR",
                  )}
                </b>{" "}
                — os mais antigos são usados primeiro.
              </>
            )}
            {account.coinsTotalExpired > 0 && (
              <>
                {account.coinsNextExpiryAt ? " " : ""}
                {account.coinsTotalExpired.toLocaleString("pt-BR")} Coins de
                bônus já venceram e estão fora do saldo.
              </>
            )}
          </p>
        )}
        {source === "local-fallback" && <FallbackNotice />}
      </article>

      <article className="border-2 border-[#3a2f14] bg-[#14110a] px-5 py-5">
        <h3
          className="text-[11px] leading-[2] text-[#ffd94d] [text-shadow:2px_2px_0_#000]"
          style={{ fontFamily: "'Press Start 2P', monospace" }}
        >
          ▸ Extrato
        </h3>
        {account.coinEntries.length === 0 ? (
          <p className="mt-4 text-[15px] leading-[1.55] text-[#b3a888]">
            {account.mode === "example"
              ? "Nenhuma movimentação detalhada neste exemplo — o extrato real mostra aqui cada ganho e cada uso de Coins, com data e pedido."
              : "Nenhuma movimentação registrada nesta conta ainda."}
          </p>
        ) : (
          <ul className="mt-4 grid gap-3">
            {account.coinEntries.map((entry) => (
              <li
                key={entry.id}
                className="flex items-baseline justify-between gap-4 border-2 border-[#26200f] bg-[#0d0b07] px-4 py-3"
              >
                <div>
                  <p className="text-[15px] font-bold text-[#f7f1de]">
                    {entry.delta > 0 ? "+" : ""}
                    {entry.delta.toLocaleString("pt-BR")} Coins
                  </p>
                  <p className="mt-1 text-[14px] leading-[1.5] text-[#b3a888]">
                    {entry.reason}
                  </p>
                </div>
                <p className="flex-none text-[13px] text-[#7d735c]">
                  {new Date(entry.createdAt).toLocaleDateString("pt-BR")}
                </p>
              </li>
            ))}
          </ul>
        )}
      </article>

      <article className="border-2 border-[#3a2f14] bg-[#14110a] px-5 py-5 lg:col-span-2">
        <h3
          className="text-[11px] leading-[2] text-[#ffd94d] [text-shadow:2px_2px_0_#000]"
          style={{ fontFamily: "'Press Start 2P', monospace" }}
        >
          ▸ Regra do teto de 40%
        </h3>
        <p className="mt-4 text-[16px] leading-[1.55] text-[#b3a888]">
          Na próxima compra, seus Coins abatem{" "}
          <b className="font-bold text-[#ffd94d]">
            até {usageCapPercent}% do valor da peça
          </b>
          . Com o saldo de {account.coinsBalance} Coins, o desconto máximo numa
          peça de R$ 300 seria de{" "}
          <b className="font-bold text-[#ffd94d]">
            {Math.floor((300 * usageCapPercent) / 100)} Coins
          </b>{" "}
          — o restante você paga do jeito normal: entrada + saldo antes do
          envio. O cashback vale para pedido avulso; nos planos de coleção vale
          o bônus do plano, sem somar.
        </p>
      </article>
    </div>
  );
}
