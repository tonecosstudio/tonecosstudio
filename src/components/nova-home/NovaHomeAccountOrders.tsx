import type { ExampleAccount } from "@/services/account/tonart-account-example";
import { NovaHomeAccountStepper } from "./NovaHomeAccountStepper";

/**
 * Pedidos e produção da Minha Conta (exemplo): só o pedido de exemplo
 * consta aqui — os pedidos reais aparecem após o login, quando a conta
 * tiver fonte no banco. Sem valor, sem data e sem prazo inventados.
 */
export function NovaHomeAccountOrders({
  account,
}: {
  account: ExampleAccount;
}) {
  return (
    <div className="grid gap-4">
      {account.orders.map((order) => (
        <article
          key={order.id}
          className="grid items-start gap-5 border-2 border-[#3a2f14] bg-[#14110a] px-5 py-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
        >
          <div>
            <img
              src={order.image}
              alt={order.imageAlt}
              className="aspect-[3/2] w-full border-2 border-[#26200f] object-cover"
            />
            <p className="mt-4 text-[19px] font-bold uppercase tracking-[0.05em] text-[#f7f1de]">
              {order.character}
            </p>
            <p className="mt-1 inline-flex items-center border-2 border-[#f5b90d] bg-[rgba(245,185,13,0.12)] px-3 py-1 text-[12.5px] font-bold uppercase tracking-[0.08em] text-[#ffd94d]">
              Em produção
            </p>
            <p className="mt-3 text-[15px] leading-[1.55] text-[#b3a888]">
              Pedido de exemplo, sem valor ou prazo registrado no briefing. A
              etapa atual é provisória, a confirmar com o estúdio.
            </p>
          </div>
          <div>
            <h3
              className="text-[11px] leading-[2] text-[#ffd94d] [text-shadow:2px_2px_0_#000]"
              style={{ fontFamily: "'Press Start 2P', monospace" }}
            >
              ▸ Etapas da produção
            </h3>
            <NovaHomeAccountStepper currentStage={order.currentStage} />
          </div>
        </article>
      ))}
      <p className="text-[14px] leading-[1.55] text-[#7d735c]">
        Nenhum outro pedido neste exemplo. Na conta real, cada pedido mostra
        aqui o seu andamento — da entrada à entrega.
      </p>
    </div>
  );
}
