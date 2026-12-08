/**
 * Aviso de fonte temporária — valores comerciais do fallback local.
 *
 * Mostrado sempre que um valor exibido veio do manifesto local
 * (`tonart-commercial-fallback.json`) porque o banco ainda não tem as
 * regras. Nunca apresentar esses valores como dado do banco.
 */
export function FallbackNotice() {
  return (
    <p className="mt-3 text-xs leading-6 text-[hsl(var(--gold-accent)/0.85)]">
      Fonte temporária: valores locais — as regras ainda não estão no banco. O
      orçamento confirma cada caso.
    </p>
  );
}
