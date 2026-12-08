import { levelForPiecesReceived } from "@/hooks/useCoinsRules";
import type {
  CoinsRules,
  CommercialRulesSource,
} from "@/services/coins/coins-rules-service";
import type { ExampleAccount } from "@/services/account/tonart-account-example";
import { NovaHomeAccountStepper } from "./NovaHomeAccountStepper";

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--gold-accent))]";

const pixelTitle =
  "text-[11px] leading-[2] text-[#ffd94d] [text-shadow:2px_2px_0_#000]";

/**
 * Visão geral da Minha Conta (exemplo): pedido em produção com o stepper
 * de etapas e a foto da bancada, últimos Coins, coleção Akatsuki 4/12,
 * níveis exclusivos da coleção, emblema e ranking.
 *
 * Quais 4 personagens da Akatsuki estão na coleção de exemplo não constam
 * no briefing nem no repo — a grade mostra os 12 espaços com 4 marcados
 * como "Na coleção", sem atribuir personagem. A etapa atual do Zoro
 * (Pintura Artesanal) também é provisória. Ambos estão pendentes de
 * confirmação do dono (ver `docs/TONART-HOME-MIGRATION.md`, Fase 4).
 */
export function NovaHomeAccountOverview({
  account,
  rules,
  onGoToCoins,
  onGoToLevels,
}: {
  account: ExampleAccount;
  rules?: CoinsRules;
  source?: CommercialRulesSource;
  onGoToCoins: () => void;
  onGoToLevels: () => void;
}) {
  const order = account.orders[0];
  const piecesReceived = account.profile.piecesReceived;
  const level = rules
    ? levelForPiecesReceived(piecesReceived, rules)
    : undefined;
  const akatsuki = account.akatsuki;
  const akatsukiPercent = Math.round(
    (akatsuki.ownedCount / akatsuki.total) * 100,
  );

  return (
    <div className="grid gap-4">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <article className="border-2 border-[#3a2f14] bg-[#14110a] px-5 py-5">
          <h3
            className={pixelTitle}
            style={{ fontFamily: "'Press Start 2P', monospace" }}
          >
            ▸ Pedido em produção
          </h3>
          <img
            src={order.image}
            alt={order.imageAlt}
            className="mt-4 aspect-[3/2] w-full border-2 border-[#26200f] object-cover"
          />
          <p className="mt-4 text-[19px] font-bold uppercase tracking-[0.05em] text-[#f7f1de]">
            {order.character}
          </p>
          <p className="mt-1 text-[15px] leading-[1.55] text-[#b3a888]">
            Em produção na bancada — acompanhe as etapas abaixo. A etapa atual é
            de exemplo, a confirmar com o estúdio.
          </p>
          <NovaHomeAccountStepper currentStage={order.currentStage} />
        </article>

        <div className="grid gap-4">
          <article className="border-2 border-[#f5b90d] bg-[#14110a] px-5 py-5 shadow-[8px_8px_0_rgba(245,185,13,0.14)]">
            <h3
              className={pixelTitle}
              style={{ fontFamily: "'Press Start 2P', monospace" }}
            >
              ▸ Últimos Coins
            </h3>
            <p className="mt-4 text-[40px] font-bold leading-none text-[#f7f1de]">
              {account.coins.balance.toLocaleString("pt-BR")}{" "}
              <span className="text-[20px] text-[#ffd94d]">Coins</span>
            </p>
            <p className="mt-2 text-[15px] leading-[1.55] text-[#b3a888]">
              Saldo da conta de exemplo. Cashback atual de{" "}
              <b className="font-bold text-[#ffd94d]">
                {level ? `${level.cashbackPercent}%` : "7%"} por pedido
              </b>{" "}
              — nível {level ? level.name : "Guardião"}.
            </p>
            <button
              type="button"
              onClick={onGoToCoins}
              className={`mt-4 inline-flex min-h-11 items-center border-2 border-[#f5b90d] px-4 text-[13px] font-bold uppercase tracking-[0.08em] text-[#ffd94d] hover:bg-[rgba(245,185,13,0.12)] ${focus}`}
            >
              Ver extrato e regras ▸
            </button>
          </article>

          <article className="border-2 border-[#3a2f14] bg-[#14110a] px-5 py-5">
            <h3
              className={pixelTitle}
              style={{ fontFamily: "'Press Start 2P', monospace" }}
            >
              ▸ Seu nível
            </h3>
            <p className="mt-4 text-[19px] font-bold uppercase tracking-[0.05em] text-[#f7f1de]">
              {level ? level.name : "Guardião"}
            </p>
            <p className="mt-1 text-[15px] leading-[1.55] text-[#b3a888]">
              {piecesReceived} de 12 peças rumo ao{" "}
              <b className="font-bold text-[#ffd94d]">Lenda</b> — falta 1 peça.
            </p>
            <div
              className="mt-3 h-[10px] bg-[#26200f]"
              role="progressbar"
              aria-valuenow={piecesReceived}
              aria-valuemin={0}
              aria-valuemax={12}
              aria-label="Progresso rumo ao nível Lenda"
            >
              <div
                className="h-full bg-[#f5b90d]"
                style={{ width: `${(piecesReceived / 12) * 100}%` }}
              />
            </div>
            <button
              type="button"
              onClick={onGoToLevels}
              className={`mt-4 inline-flex min-h-11 items-center border-2 border-[#3a2f14] px-4 text-[13px] font-bold uppercase tracking-[0.08em] text-[#f7f1de] hover:border-[#f5b90d] hover:text-[#ffd94d] ${focus}`}
            >
              Ver todos os níveis ▸
            </button>
          </article>
        </div>
      </div>

      <article className="border-2 border-[#3a2f14] bg-[#14110a] px-5 py-5">
        <h3
          className={pixelTitle}
          style={{ fontFamily: "'Press Start 2P', monospace" }}
        >
          ▸ Coleção Akatsuki
        </h3>
        <img
          src={akatsuki.image}
          alt={akatsuki.imageAlt}
          className="mt-4 aspect-[21/9] w-full border-2 border-[#26200f] object-cover"
        />
        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[19px] font-bold uppercase tracking-[0.05em] text-[#f7f1de]">
            {akatsuki.ownedCount} de {akatsuki.total} peças
          </p>
          <p className="text-[14px] font-bold uppercase tracking-[0.08em] text-[#ffd94d]">
            {akatsukiPercent}%
          </p>
        </div>
        <div
          className="mt-3 h-[10px] bg-[#26200f]"
          role="progressbar"
          aria-valuenow={akatsuki.ownedCount}
          aria-valuemin={0}
          aria-valuemax={akatsuki.total}
          aria-label="Progresso da coleção Akatsuki"
        >
          <div
            className="h-full bg-[#f5b90d]"
            style={{ width: `${akatsukiPercent}%` }}
          />
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: akatsuki.total }, (_, index) => {
            const owned = index < akatsuki.ownedCount;
            return (
              <div
                key={index}
                className={`border-2 px-3 py-3 text-center ${
                  owned
                    ? "border-[#f5b90d] bg-[#1a160d]"
                    : "border-[#3a2f14] bg-[#0d0b07]"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`mx-auto mb-2 block h-[10px] w-[10px] ${
                    owned ? "bg-[#f5b90d]" : "bg-[#3a2f14]"
                  }`}
                />
                <p
                  className={`text-[12px] font-bold uppercase tracking-[0.08em] ${
                    owned ? "text-[#ffd94d]" : "text-[#7d735c]"
                  }`}
                >
                  Peça {index + 1}
                </p>
                <p className="mt-1 text-[12.5px] font-semibold leading-[1.4] text-[#b3a888]">
                  {owned ? "Na coleção" : "A colecionar"}
                </p>
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-[13.5px] leading-[1.5] text-[#7d735c]">
          Personagens da coleção de exemplo — a confirmar com o dono. Os nomes
          dos personagens não constam no briefing nem no repo.
        </p>

        <div className="mt-6 grid gap-4 border-t-2 border-dashed border-[#26200f] pt-5 sm:grid-cols-3">
          <div>
            <p className="text-[13px] font-bold uppercase tracking-[0.12em] text-[#ff8a1e]">
              Nível exclusivo
            </p>
            <p className="mt-2 text-[16px] font-bold uppercase leading-[1.4] text-[#f7f1de]">
              Guardião da Akatsuki
            </p>
            <p className="mt-1 text-[14.5px] leading-[1.5] text-[#b3a888]">
              6 peças da coleção — faltam 2.
            </p>
          </div>
          <div>
            <p className="text-[13px] font-bold uppercase tracking-[0.12em] text-[#ff8a1e]">
              Nível exclusivo
            </p>
            <p className="mt-2 text-[16px] font-bold uppercase leading-[1.4] text-[#f7f1de]">
              Mestre da Akatsuki
            </p>
            <p className="mt-1 text-[14.5px] leading-[1.5] text-[#b3a888]">
              12 peças da coleção — faltam 8.
            </p>
          </div>
          <div>
            <p className="text-[13px] font-bold uppercase tracking-[0.12em] text-[#ff8a1e]">
              Emblema e ranking
            </p>
            <p className="mt-2 text-[16px] font-bold uppercase leading-[1.4] text-[#f7f1de]">
              Akatsuki Completa
            </p>
            <p className="mt-1 text-[14.5px] leading-[1.5] text-[#b3a888]">
              Emblema bloqueado até completar as 12 peças. Ranking da coleção
              sem posição neste exemplo.
            </p>
          </div>
        </div>
      </article>
    </div>
  );
}
