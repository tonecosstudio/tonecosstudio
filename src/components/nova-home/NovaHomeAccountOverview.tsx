import {
  levelForPiecesReceived,
  nextLevelForPiecesReceived,
} from "@/hooks/useCoinsRules";
import { AKATSUKI_GUARDIAN_MIN_OWNED } from "@/services/collections/collection-progress-service";
import type {
  CoinsRules,
  CommercialRulesSource,
} from "@/services/coins/coins-rules-service";
import type { AccountView } from "@/services/account/tonart-account-view";
import { NovaHomeAccountStepper } from "./NovaHomeAccountStepper";

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--gold-accent))]";

const pixelTitle =
  "text-[11px] leading-[2] text-[#ffd94d] [text-shadow:2px_2px_0_#000]";

/**
 * Visão geral da Minha Conta: pedido em produção com o stepper de etapas
 * e a foto da bancada (exemplo), últimos Coins, coleção Akatsuki,
 * níveis exclusivos da coleção, emblema e ranking.
 *
 * Na conta real, o pedido vem dos orçamentos do cliente: sem foto da
 * bancada e sem etapa quando não há linha na fila de produção — nesses
 * casos a etapa fica "a confirmar", nunca inventada. A quantidade da
 * Akatsuki na conta real vem de `listMyCollectionProgress` e fica
 * "a confirmar" quando a coleção ainda não está configurada no admin.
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
  account: AccountView;
  rules?: CoinsRules;
  source?: CommercialRulesSource;
  onGoToCoins: () => void;
  onGoToLevels: () => void;
}) {
  const order = account.orders[0];
  const piecesReceived = account.piecesReceived;
  const level =
    rules && piecesReceived !== null
      ? levelForPiecesReceived(piecesReceived, rules)
      : undefined;
  const nextLevel =
    rules && piecesReceived !== null
      ? nextLevelForPiecesReceived(piecesReceived, rules)
      : undefined;
  const akatsukiOwned = account.akatsukiOwned;
  const akatsukiTotal = account.akatsukiTotal;
  const akatsukiPercent =
    akatsukiOwned === null
      ? null
      : Math.round((akatsukiOwned / akatsukiTotal) * 100);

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
          {order ? (
            <>
              {order.image && (
                <img
                  src={order.image}
                  alt={order.imageAlt ?? ""}
                  className="mt-4 aspect-[3/2] w-full border-2 border-[#26200f] object-cover"
                />
              )}
              <p className="mt-4 text-[19px] font-bold uppercase tracking-[0.05em] text-[#f7f1de]">
                {order.title}
              </p>
              <p className="mt-1 text-[15px] leading-[1.55] text-[#b3a888]">
                {account.mode === "example"
                  ? "Em produção na bancada — acompanhe as etapas abaixo. A etapa atual é de exemplo, a confirmar com o estúdio."
                  : `Status: ${order.statusLabel}${order.detail ? ` — ${order.detail}` : ""}`}
              </p>
              {order.currentStage ? (
                <NovaHomeAccountStepper currentStage={order.currentStage} />
              ) : (
                <p className="mt-3 text-[14.5px] leading-[1.55] text-[#b3a888]">
                  Etapa a confirmar com o estúdio.
                </p>
              )}
            </>
          ) : (
            <p className="mt-4 text-[15px] leading-[1.55] text-[#b3a888]">
              Nenhum pedido registrado nesta conta ainda.
            </p>
          )}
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
              {account.coinsBalance.toLocaleString("pt-BR")}{" "}
              <span className="text-[20px] text-[#ffd94d]">Coins</span>
            </p>
            <p className="mt-2 text-[15px] leading-[1.55] text-[#b3a888]">
              {account.mode === "example"
                ? "Saldo da conta de exemplo."
                : "Saldo da sua conta."}{" "}
              Cashback atual de{" "}
              <b className="font-bold text-[#ffd94d]">
                {level ? `${level.cashbackPercent}%` : "a confirmar"}{" "}
                por pedido
              </b>{" "}
              — nível {level ? level.name : "a confirmar"}.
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
              {level ? level.name : "A confirmar"}
            </p>
            <p className="mt-1 text-[15px] leading-[1.55] text-[#b3a888]">
              {piecesReceived === null ? (
                "Peças recebidas a confirmar — o nível aparece aqui quando o estúdio confirmar."
              ) : nextLevel ? (
                <>
                  {piecesReceived} de {nextLevel.minPieces} peças rumo ao{" "}
                  <b className="font-bold text-[#ffd94d]">{nextLevel.name}</b>{" "}
                  — falta {nextLevel.minPieces - piecesReceived} peça
                  {nextLevel.minPieces - piecesReceived === 1 ? "" : "s"}.
                </>
              ) : level ? (
                `${level.name} alcançado — nível máximo.`
              ) : (
                "Nível a confirmar — o nível aparece aqui quando as regras forem carregadas."
              )}
            </p>
            <div
              className="mt-3 h-[10px] bg-[#26200f]"
              role="progressbar"
              aria-valuenow={piecesReceived ?? 0}
              aria-valuemin={0}
              aria-valuemax={
                nextLevel ? nextLevel.minPieces : (piecesReceived ?? 0)
              }
              aria-label={
                nextLevel
                  ? `Progresso rumo ao nível ${nextLevel.name}`
                  : "Progresso de nível"
              }
            >
              <div
                className="h-full bg-[#f5b90d]"
                style={{
                  width: `${
                    nextLevel
                      ? ((piecesReceived ?? 0) / nextLevel.minPieces) * 100
                      : level
                        ? 100
                        : 0
                  }%`,
                }}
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
        {account.akatsukiImage && (
          <img
            src={account.akatsukiImage}
            alt={account.akatsukiImageAlt ?? ""}
            className="mt-4 aspect-[21/9] w-full border-2 border-[#26200f] object-cover"
          />
        )}
        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[19px] font-bold uppercase tracking-[0.05em] text-[#f7f1de]">
            {akatsukiOwned === null
              ? "Quantidade a confirmar"
              : `${akatsukiOwned} de ${akatsukiTotal} peças`}
          </p>
          {akatsukiPercent !== null && (
            <p className="text-[14px] font-bold uppercase tracking-[0.08em] text-[#ffd94d]">
              {akatsukiPercent}%
            </p>
          )}
        </div>
        <div
          className="mt-3 h-[10px] bg-[#26200f]"
          role="progressbar"
          aria-valuenow={akatsukiOwned ?? 0}
          aria-valuemin={0}
          aria-valuemax={akatsukiTotal}
          aria-label="Progresso da coleção Akatsuki"
        >
          <div
            className="h-full bg-[#f5b90d]"
            style={{ width: `${akatsukiPercent ?? 0}%` }}
          />
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: akatsukiTotal }, (_, index) => {
            const owned = akatsukiOwned !== null && index < akatsukiOwned;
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
          {account.mode === "example"
            ? "Personagens da coleção de exemplo — a confirmar com o dono. Os nomes dos personagens não constam no briefing nem no repo."
            : akatsukiOwned === null
              ? "Quantidade de peças da coleção a confirmar — sem fonte verificada no momento."
              : "Quantidade confirmada pelas entregas registradas na sua conta."}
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
              {akatsukiOwned === null
                ? "Quantidade a confirmar."
                : `${AKATSUKI_GUARDIAN_MIN_OWNED} peças da coleção — faltam ${Math.max(0, AKATSUKI_GUARDIAN_MIN_OWNED - akatsukiOwned)}.`}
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
              {akatsukiOwned === null
                ? "Quantidade a confirmar."
                : `${akatsukiTotal} peças da coleção — faltam ${Math.max(0, akatsukiTotal - akatsukiOwned)}.`}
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
              {akatsukiOwned == null
                ? "Quantidade a confirmar — o emblema aparece aqui quando a coleção estiver completa."
                : akatsukiOwned >= akatsukiTotal
                  ? "Emblema conquistado — coleção completa, exibido na sua conta e no perfil."
                  : `Emblema bloqueado até completar as ${akatsukiTotal} peças — você tem ${akatsukiOwned}.`}{" "}
              Ranking da coleção{" "}
              {account.mode === "example"
                ? "sem posição neste exemplo."
                : "a confirmar."}
            </p>
          </div>
        </div>
      </article>
    </div>
  );
}
