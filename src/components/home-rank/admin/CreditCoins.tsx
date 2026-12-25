import { useState, type FormEvent } from "react";
import { useDeskAction } from "@/hooks/useDesk";
import { creditCoins } from "@/services/admin/desk/desk-service";
import type { DeskCustomer } from "@/services/admin/desk/customers";
import { Fail } from "./parts";

const MAX = 10_000;

export function CreditCoins({
  customer,
  done,
}: {
  customer: Pick<DeskCustomer, "id" | "email" | "name">;
  done: () => Promise<unknown>;
}) {
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  // Mesma chave enquanto o crédito não der certo: repetir o clique não dobra.
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [result, setResult] = useState("");
  const { busy, error, run } = useDeskAction("coins");
  const value = Number(amount);
  const valid =
    Number.isInteger(value) &&
    value >= 1 &&
    value <= MAX &&
    reason.trim().length >= 4;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    setResult("");
    void run(async () => {
      await creditCoins({
        userId: customer.id,
        email: customer.email,
        amount: value,
        reason: reason.trim(),
        referenceKey: key,
      });
      setKey(crypto.randomUUID());
      setResult(
        `${value.toLocaleString("pt-BR")} Coins no saldo de ${customer.name || customer.email}.`,
      );
      setAmount("");
      setReason("");
      await done();
    });
  };
  return (
    <form className="hr-panel" onSubmit={submit}>
      <div className="ad-two ad-credit">
        <label>
          Quantidade
          <input
            required
            type="number"
            min="1"
            max={MAX}
            step="1"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
        </label>
        <label>
          Motivo
          <input
            required
            minLength={4}
            maxLength={200}
            placeholder="O cliente vê no extrato"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </label>
      </div>
      <Fail text={error} />
      {result && (
        <p className="hr-ok" role="status">
          {result}
        </p>
      )}
      <button
        type="submit"
        className="hr-button ad-start"
        disabled={busy || !valid}
      >
        {busy ? "Creditando…" : "Creditar"}
      </button>
    </form>
  );
}
