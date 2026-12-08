import { levelForPiecesReceived } from "@/hooks/useCoinsRules";
import type {
  CoinsRules,
  CommercialRulesSource,
} from "@/services/coins/coins-rules-service";
import type { ExampleAccount } from "@/services/account/tonart-account-example";
import { FallbackNotice } from "@/components/arcade/FallbackNotice";

/**
 * Coins da Minha Conta (exemplo): saldo, extrato e a regra do teto de 40%.
 *
 * O extrato itemizado está vazio no exemplo — nenhuma movimentação veio
 * no briefing, e movimentação não se inventa. As regras (cashback, teto)
 * vêm do serviço de Coins (banco primeiro, fallback local com aviso).
 */
export function NovaHomeAccountCoins({
  account,
  rules,
  source,
}: {
  account: ExampleAccount;
  rules?: CoinsRules;
  source?: CommercialRulesSource;
}) {
  const level = rules
    ? levelForPiecesReceived(account.profile.piecesReceived, rules)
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
          {account.coins.balance.toLocaleString("pt-BR")}{" "}
          <span className="text-[20px] text-[#ffd94d]">Coins</span>
        </p>
        <p className="mt-2 text-[15px] leading-[1.55] text-[#b3a888]">
          1 Coin = R$ 1 de desconto na próxima peça. Cashback atual de{" "}
          <b className="font-bold text-[#ffd94d]">
            {level ? `${level.cashbackPercent}%` : "7%"} por pedido
          </b>{" "}
          — nível {level ? level.name : "Guardião"}.
        </p>
        {source === "local-fallback" && <FallbackNotice />}
      </article>

      <article className="border-2 border-[#3a2f14] bg-[#14110a] px-5 py-5">
        <h3
          className="text-[11px] leading-[2] text-[#ffd94d] [text-shadow:2px_2px_0_#000]"
          style={{ fontFamily: "'Press Start 2P', monospace" }}
        >
          ▸ Extrato
        </h3>
        {account.coins.statement.length === 0 ? (
          <p className="mt-4 text-[15px] leading-[1.55] text-[#b3a888]">
            Nenhuma movimentação detalhada neste exemplo — o extrato real mostra
            aqui cada ganho e cada uso de Coins, com data e pedido.
          </p>
        ) : null}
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
          . Com o saldo de exemplo de {account.coins.balance} Coins, o desconto
          máximo numa peça de R$ 300 seria de{" "}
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
