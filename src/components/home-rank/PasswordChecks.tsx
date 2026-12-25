import { AUTH_PASSWORD_POLICY } from "@/config/auth";

const CHECKS = [
  {
    label: `${AUTH_PASSWORD_POLICY.minimumLength} caracteres`,
    ok: (v: string) => v.length >= AUTH_PASSWORD_POLICY.minimumLength,
  },
  {
    label: "maiúscula e minúscula",
    ok: (v: string) => /[a-z]/.test(v) && /[A-Z]/.test(v),
  },
  { label: "número", ok: (v: string) => /\d/.test(v) },
  { label: "símbolo", ok: (v: string) => /[^A-Za-z0-9]/.test(v) },
];

/** O que a senha nova precisa ter, marcado enquanto a pessoa digita. */
export function PasswordChecks({ value }: { value: string }) {
  return (
    <ul className="hr-password" aria-label="A senha precisa ter">
      {CHECKS.map((check) => (
        <li key={check.label} data-ok={check.ok(value)}>
          {check.label}
        </li>
      ))}
    </ul>
  );
}
