import { useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { CollectionCalendar } from "@/components/home-rank/CollectionCalendar";
import { usePlanChoice } from "@/components/home-rank/CollectionJoin";
import { PageTop } from "@/components/home-rank/PageTop";
import { PlanPicker } from "@/components/home-rank/PlanPicker";
import { RankChrome } from "@/components/home-rank/RankChrome";
import { formatMoney, pieceLabel } from "@/components/home-rank/ranks";
import { SignedInOnly } from "@/components/home-rank/SignedInOnly";
import { homeRankCollectionPath, PUBLIC_ROUTES } from "@/config/routes";
import { useCollections } from "@/hooks/useCollections";
import {
  monthLong,
  type Collection,
} from "@/services/collections/collection-calendar";
import { requestCollection } from "@/services/collections/collections-service";
import { collectionPayment } from "@/services/collector/collection-payment";
import { collectorErrorText } from "@/services/collector/collector-service";

/** Endereços antigos usavam o nome do plano em vez do número de peças. */
const OLD_PLANS: Record<string, number> = {
  trimestral: 3,
  semestral: 6,
  completa: 12,
};

function Subscribe({ collection }: { collection: Collection }) {
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const wanted = params.get("plano") ?? "";
  const choice = usePlanChoice(collection, {
    pieces: OLD_PLANS[wanted] ?? (Number(wanted) || undefined),
    mode: params.get("pagamento") === "full" ? "full" : "monthly",
  });
  const { plans, plan, failed, payment, mode, setMode, setPieces, schedule } =
    choice;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const cost = plan ? collectionPayment(plan, mode, payment) : null;
  const dated = collection.launchMonth !== null;

  const send = async () => {
    if (!plan || !cost || busy) return;
    setBusy(true);
    setError("");
    try {
      await requestCollection({
        collection,
        pieces: plan.pieces,
        paymentMode: mode,
        shownTotal: cost.total,
      });
      await Promise.all(
        ["my-collector-card", "admin-collector-inbox"].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      );
      setSent(true);
      window.scrollTo(0, 0);
    } catch (reason) {
      setError(collectorErrorText(reason));
    } finally {
      setBusy(false);
    }
  };

  return (
    <RankChrome
      rank={collection.accent}
      title={`Assinar a coleção ${collection.name}`}
      description="Escolha quantas peças quer receber e como prefere pagar."
      signedIn
    >
      <PageTop
        title={
          sent ? "Pedido recebido" : `Assinar a coleção ${collection.name}`
        }
      >
        <p>
          {sent
            ? "Nada foi cobrado. Vamos conferir o frete e avisar por e-mail. Aí é só pagar pela sua conta, e o mês de cada peça aparece lá."
            : "Você recebe uma peça por vez, pelo mesmo preço até o fim do plano."}
        </p>
        {sent && (
          <Link
            className="hr-button hr-gap"
            to={`${PUBLIC_ROUTES.homeRankAccount}/colecoes`}
          >
            Ver minhas coleções
          </Link>
        )}
      </PageTop>
      {!sent && (
        <section className="hr-section">
          <div className="hr-wrap hr-claim">
            <div>
              <h2>Seu plano</h2>
              {failed ? (
                <p className="hr-note" role="alert">
                  Os valores estão indisponíveis agora.{" "}
                  <Link className="hr-link" to={PUBLIC_ROUTES.homeRankQuote}>
                    Peça um orçamento
                  </Link>
                </p>
              ) : plan ? (
                <PlanPicker
                  collection={collection.name}
                  size={collection.items.length}
                  plans={plans}
                  selected={plan.pieces}
                  onSelect={setPieces}
                  mode={mode}
                  onModeChange={setMode}
                  payment={payment}
                />
              ) : (
                <p role="status">Carregando os planos…</p>
              )}
              {schedule.length > 0 && dated && (
                <>
                  <h3 className="hr-gap">Suas peças</h3>
                  <CollectionCalendar
                    items={schedule.map(({ item, month }) => ({
                      ...item,
                      month,
                    }))}
                  />
                </>
              )}
            </div>
            {plan && cost && (
              <div className="hr-panel" aria-live="polite">
                <h2>Resumo</h2>
                <dl className="hr-summary">
                  <div>
                    <dt>Peças</dt>
                    <dd>{pieceLabel(plan.pieces)}, uma por vez</dd>
                  </div>
                  {schedule.length > 0 && dated && (
                    <div>
                      <dt>De</dt>
                      <dd>
                        {monthLong(schedule[0].month)} a{" "}
                        {monthLong(schedule.at(-1)!.month)}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt>
                      {mode === "monthly" ? "Por mês" : "Pagamento único"}
                    </dt>
                    <dd>{formatMoney(cost.installment)}</dd>
                  </div>
                  <div>
                    <dt>Total no Pix</dt>
                    <dd>{formatMoney(cost.total)}</dd>
                  </div>
                  {plan.bonusCoins > 0 && (
                    <div>
                      <dt>Bônus</dt>
                      <dd>{plan.bonusCoins} Coins</dd>
                    </div>
                  )}
                </dl>
                {error && (
                  <p className="hr-error" role="alert">
                    {error}
                  </p>
                )}
                <button
                  type="button"
                  className="hr-button"
                  disabled={busy}
                  onClick={() => void send()}
                >
                  {busy ? "Enviando…" : "Pedir esta assinatura"}
                </button>
                <p className="hr-note">
                  Nenhuma cobrança agora. Confirmamos o frete antes de você
                  pagar.
                  {mode === "monthly" &&
                    plan.pieces > 1 &&
                    " No mensal, a cobrança é automática, para sozinha na última parcela e você cancela quando quiser."}
                </p>
              </div>
            )}
          </div>
        </section>
      )}
    </RankChrome>
  );
}

function Choose() {
  const [params] = useSearchParams();
  const collections = useCollections();
  if (collections.isPending) return null;
  const slug = params.get("colecao");
  const open =
    collections.data?.filter(
      (item) => item.state === "open" && item.slotsLeft !== 0,
    ) ?? [];
  const collection = slug ? open.find((item) => item.slug === slug) : open[0];
  if (collection) return <Subscribe collection={collection} />;
  return (
    <Navigate
      to={
        slug ? homeRankCollectionPath(slug) : PUBLIC_ROUTES.homeRankCollections
      }
      replace
    />
  );
}

export default function RankSubscribePage() {
  return <SignedInOnly>{() => <Choose />}</SignedInOnly>;
}
