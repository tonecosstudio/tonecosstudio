import { useQuery } from "@tanstack/react-query";
import { formatMoney } from "../ranks";
import { formatDate } from "./parts";
import {
  loadOrderRefunds,
  type OrderRefund,
} from "@/services/payments/online-payment-service";

const METHOD = {
  pix: "no Pix",
  card: "no cartão",
  manual: "direto pela equipe",
};

function label(refund: OrderRefund): string {
  if (refund.kind === "dispute")
    return refund.status === "pending"
      ? "Contestação aberta no banco"
      : refund.status === "succeeded"
        ? "Contestação perdida"
        : "Contestação encerrada sem perda";
  if (refund.status === "pending") return "Devolução em andamento";
  return refund.status === "failed" ? "Devolução não deu certo" : "Devolvido";
}

/** O que voltou para o cliente. O banco decide o que cada um pode ver. */
export function Refunds({
  orderId,
  total = 0,
}: {
  orderId: string;
  /** Mudou o total devolvido, a lista é lida de novo. */
  total?: number;
}) {
  const { data } = useQuery({
    queryKey: ["rank-order", "refunds", orderId, total],
    queryFn: () => loadOrderRefunds(orderId),
    retry: false,
  });
  if (!data?.length) return null;
  return (
    <section>
      <h2>Devoluções</h2>
      <ol className="ac-history">
        {data.map((refund) => (
          <li key={refund.id}>
            <b>
              {label(refund)}: {formatMoney(refund.amount)}{" "}
              {METHOD[refund.method]}
            </b>
            <span>{formatDate(refund.createdAt)}</span>
            {refund.note && <span>{refund.note}</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}
