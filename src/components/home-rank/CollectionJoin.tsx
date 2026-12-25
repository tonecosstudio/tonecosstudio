import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BellRing } from "lucide-react";
import { homeRankSubscribePath, PUBLIC_ROUTES } from "@/config/routes";
import { useCollectorSettings } from "@/hooks/useCollector";
import { useCollectorSession } from "@/hooks/useCollectorSession";
import { useMyCollections, useOffers } from "@/hooks/useCollections";
import { DEFAULT_COLLECTOR_SETTINGS } from "@/services/collector/collector-settings-service";
import type { CollectionPaymentMode } from "@/services/collector/collection-payment";
import {
  buildSchedule,
  firstMonth,
  joinDeadline,
  monthName,
  type Collection,
} from "@/services/collections/collection-calendar";
import { setCollectionInterest } from "@/services/collections/collections-service";
import { rankAccountsOpen } from "./access";
import { CardPrice } from "./CardPrice";
import { PlanPicker, usableMode } from "./PlanPicker";
import { formatMoney } from "./ranks";

const DEFAULT_PIECES = 6;

/** Plano escolhido e as peças que ele traz, para a página e a home. */
export function usePlanChoice(
  collection: Collection | undefined,
  initial?: { pieces?: number; mode?: CollectionPaymentMode },
) {
  const { offers, failed } = useOffers(collection);
  const payment = (useCollectorSettings().data ?? DEFAULT_COLLECTOR_SETTINGS)
    .payment;
  const [chosen, setPieces] = useState<number | null>(initial?.pieces ?? null);
  const [chosenMode, setMode] = useState<CollectionPaymentMode>(
    initial?.mode ?? "monthly",
  );
  const single = offers.find((plan) => plan.pieces === 1);
  const plans = offers.filter((plan) => plan.pieces > 1);
  const plan =
    plans.find((item) => item.pieces === chosen) ??
    plans.find((item) => item.pieces === DEFAULT_PIECES) ??
    plans.at(-1);
  const start = collection ? firstMonth(collection) : null;
  return {
    plans,
    plan,
    single,
    failed,
    payment,
    mode: usableMode(chosenMode, payment),
    setPieces,
    setMode,
    start,
    schedule:
      collection?.state === "open" && plan && start
        ? buildSchedule(collection.items, start, plan.pieces)
        : [],
  };
}
export type PlanChoice = ReturnType<typeof usePlanChoice>;

export const slotsText = (collection: Collection) =>
  collection.slotsLeft === null
    ? null
    : collection.slotsLeft === 0
      ? "Vagas esgotadas"
      : collection.slotsLeft === 1
        ? "Última vaga"
        : `${collection.slotsLeft} vagas`;

/** "Aberta agora", "Abre em março"... O estado da coleção em poucas palavras. */
export function stateText(collection: Collection): string {
  if (collection.state === "open")
    return slotsText(collection) ?? "Aberta agora";
  if (collection.state === "closed") return "Assinaturas encerradas";
  return collection.launchMonth
    ? `Chega em ${monthName(collection.launchMonth)}`
    : "Em breve";
}

/** Aviso de abertura; pede login porque o aviso chega na conta. */
export function InterestButton({ collection }: { collection: Collection }) {
  const { pathname } = useLocation();
  const queryClient = useQueryClient();
  const session = useCollectorSession();
  const mine = useMyCollections(Boolean(session.data));
  const on = mine.data?.interests.includes(collection.id) ?? false;
  const change = useMutation({
    mutationFn: () => setCollectionInterest(collection.id, !on),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["my-collections"] }),
  });
  if (!rankAccountsOpen()) return null;
  if (!session.data) {
    return (
      <Link
        className="hr-button"
        to={`${PUBLIC_ROUTES.homeRankAccess}?depois=${encodeURIComponent(pathname)}`}
      >
        <BellRing size={20} aria-hidden="true" />
        Entrar para ser avisado
      </Link>
    );
  }
  return (
    <>
      <button
        type="button"
        className="hr-button"
        aria-pressed={on}
        disabled={change.isPending || mine.isPending}
        onClick={() => change.mutate()}
      >
        <BellRing size={20} aria-hidden="true" />
        {on ? "Vamos te avisar" : "Quero ser avisado"}
      </button>
      {on && (
        <p className="hr-note">
          O aviso chega na sua conta quando abrir. Toque de novo para cancelar.
        </p>
      )}
      {change.isError && (
        <p className="hr-error" role="alert">
          Não deu para salvar agora. Tente de novo.
        </p>
      )}
    </>
  );
}

/** Planos, primeira peça e botão de assinar. */
export function CollectionJoin({
  collection,
  choice,
}: {
  collection: Collection;
  choice: PlanChoice;
}) {
  const {
    plans,
    plan,
    single,
    failed,
    payment,
    mode,
    setPieces,
    setMode,
    start,
    schedule,
  } = choice;
  if (collection.state === "soon") {
    return (
      <div className="hr-join">
        <p>
          As assinaturas ainda não abriram. Quem pede aviso fica sabendo
          primeiro.
        </p>
        <InterestButton collection={collection} />
      </div>
    );
  }
  if (collection.state === "closed" || collection.slotsLeft === 0) {
    return (
      <div className="hr-join">
        <p>
          {collection.state === "closed"
            ? "Esta coleção não recebe mais assinantes."
            : "Todas as vagas desta coleção foram preenchidas."}{" "}
          Você ainda pode pedir uma peça avulsa.
        </p>
        <Link className="hr-button" to={PUBLIC_ROUTES.homeRankQuote}>
          Pedir orçamento
        </Link>
        {collection.state === "open" && (
          <InterestButton collection={collection} />
        )}
      </div>
    );
  }
  if (failed || plans.length === 0) {
    return (
      <div className="hr-join">
        <p className="hr-note">
          {failed
            ? "Os valores estão indisponíveis agora. Peça um orçamento para receber o preço atual."
            : "Carregando os planos…"}
        </p>
        {failed && (
          <Link className="hr-button" to={PUBLIC_ROUTES.homeRankQuote}>
            Pedir orçamento
          </Link>
        )}
      </div>
    );
  }
  const first = schedule[0];
  const deadline =
    collection.launchMonth && start ? joinDeadline(collection) : null;
  return (
    <div className="hr-join">
      <PlanPicker
        collection={collection.name}
        size={collection.items.length}
        plans={plans}
        selected={plan?.pieces ?? 0}
        onSelect={setPieces}
        mode={mode}
        onModeChange={setMode}
        payment={payment}
      />
      {first && deadline && (
        <p className="hr-join-first">
          Assinando até{" "}
          {deadline.toLocaleDateString("pt-BR", {
            day: "numeric",
            month: "long",
          })}
          , sua primeira peça é{" "}
          <b>
            {first.item.name && !first.item.hiddenNow
              ? first.item.name
              : `a de ${monthName(first.month)}`}
          </b>
          {first.item.name && !first.item.hiddenNow
            ? `, em ${monthName(first.month)}`
            : ""}
          .
        </p>
      )}
      <Link
        className="hr-button"
        to={
          rankAccountsOpen()
            ? homeRankSubscribePath(collection.slug, plan?.pieces, mode)
            : PUBLIC_ROUTES.homeRankQuote
        }
      >
        Quero esta coleção
      </Link>
      {single && (
        <div className="hr-single">
          <p>
            <b>Quer só uma?</b> Qualquer peça avulsa desta coleção
            {collection.scale
              ? `, na escala ${collection.scale},`
              : ""} custa <b>{formatMoney(single.price)} no Pix</b>.
          </p>
          <CardPrice price={single.price} />
          <Link className="hr-link" to={PUBLIC_ROUTES.homeRankQuote}>
            Pedir uma avulsa
          </Link>
        </div>
      )}
    </div>
  );
}
