import { useCardRules } from "@/hooks/useCardRules";
import { cardOptions } from "@/services/pricing/card-price";
import { formatMoney } from "./ranks";

/** Quanto fica no cartão. Some enquanto o admin não liga o cartão no site. */
export function CardPrice({ price }: { price: number }) {
  const { data: rules } = useCardRules();
  if (!rules?.visible) return null;
  const options = cardOptions(price, rules);
  const most = options.at(-1);
  if (!most) return null;
  return (
    <details className="hr-card-price">
      <summary>
        {most.installments > 1
          ? `No cartão, até ${most.installments}x de ${formatMoney(most.installment)}`
          : `No cartão, ${formatMoney(most.total)}`}
      </summary>
      <table>
        <thead>
          <tr>
            <th scope="col">Parcelas</th>
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Pix</th>
            <td>{formatMoney(price)}</td>
          </tr>
          {options.map((option) => (
            <tr key={option.installments}>
              <th scope="row">
                {option.installments === 1
                  ? "Cartão à vista"
                  : `${option.installments}x de ${formatMoney(option.installment)}`}
              </th>
              <td>{formatMoney(option.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>O total do cartão já inclui a taxa da operadora. Frete à parte.</p>
    </details>
  );
}
