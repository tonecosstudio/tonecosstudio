import { useState } from "react";

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--gold-accent))]";

/**
 * Meus dados da Minha Conta.
 *
 * Exemplo: nenhum dado pessoal de verdade — o exemplo não traz nome,
 * e-mail, telefone ou endereço, e dado pessoal não se inventa. Conta
 * real: nome e e-mail do perfil do cliente logado (só os dele, só após
 * o login); telefone, endereço e CPF continuam só no `/perfil` e nunca
 * saem da Central. As preferências abaixo só vivem nesta página.
 */
export function NovaHomeAccountData({
  profile,
}: {
  profile?: { fullName: string | null; email: string | null };
} = {}) {
  const [preferences, setPreferences] = useState({
    productionUpdates: true,
    news: true,
    offers: false,
  });

  const toggle = (key: keyof typeof preferences) => {
    setPreferences((current) => ({ ...current, [key]: !current[key] }));
  };

  const items: Array<{
    key: keyof typeof preferences;
    label: string;
    description: string;
  }> = [
    {
      key: "productionUpdates",
      label: "Atualizações de produção",
      description:
        "Avisos quando o seu pedido muda de etapa na bancada. Na conta real, estes avisos continuam sempre ativos porque afetam os seus pedidos.",
    },
    {
      key: "news",
      label: "Novidades e coleções",
      description: "Novos personagens, coleções e peças em pronta-entrega.",
    },
    {
      key: "offers",
      label: "Ofertas e Coins",
      description: "Lembretes de saldo de Coins e condições especiais.",
    },
  ];

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <article className="border-2 border-[#3a2f14] bg-[#14110a] px-5 py-5">
        <h3
          className="text-[11px] leading-[2] text-[#ffd94d] [text-shadow:2px_2px_0_#000]"
          style={{ fontFamily: "'Press Start 2P', monospace" }}
        >
          ▸ Meus dados
        </h3>
        <p className="mt-4 text-[16px] leading-[1.55] text-[#b3a888]">
          {profile
            ? "Dados da sua conta — só você vê esta página após o login."
            : "Conta de exemplo — nenhum dado pessoal aqui. Nome, e-mail, telefone e endereço da conta real aparecem nesta aba após o login, e nunca saem da Central."}
        </p>
        <dl className="mt-5 grid gap-3 border-t-2 border-dashed border-[#26200f] pt-5">
          {(
            [
              { label: "Nome", value: profile?.fullName ?? null },
              { label: "E-mail", value: profile?.email ?? null },
              { label: "Telefone", value: null },
              { label: "Endereço", value: null },
            ] as Array<{ label: string; value: string | null }>
          ).map((field) => (
            <div
              key={field.label}
              className="flex items-baseline justify-between gap-4"
            >
              <dt className="text-[14px] uppercase tracking-[0.1em] text-[#b3a888]">
                {field.label}
              </dt>
              <dd className="text-right text-[15px] font-bold text-[#7d735c]">
                {field.value ??
                  (profile
                    ? "Só no perfil completo"
                    : "Não informado neste exemplo")}
              </dd>
            </div>
          ))}
        </dl>
      </article>

      <article className="border-2 border-[#3a2f14] bg-[#14110a] px-5 py-5">
        <h3
          className="text-[11px] leading-[2] text-[#ffd94d] [text-shadow:2px_2px_0_#000]"
          style={{ fontFamily: "'Press Start 2P', monospace" }}
        >
          ▸ Preferências
        </h3>
        <p className="mt-4 text-[15px] leading-[1.55] text-[#b3a888]">
          {profile
            ? "Preferências desta página — a escolha só vale aqui."
            : "Preferências de exemplo — a escolha só vale nesta demonstração."}
        </p>
        <ul className="mt-5 grid gap-4">
          {items.map((item) => (
            <li
              key={item.key}
              className="flex items-start justify-between gap-4 border-2 border-[#26200f] bg-[#0d0b07] px-4 py-4"
            >
              <div>
                <p className="text-[15px] font-bold uppercase tracking-[0.06em] text-[#f7f1de]">
                  {item.label}
                </p>
                <p className="mt-1 text-[14px] leading-[1.5] text-[#b3a888]">
                  {item.description}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={preferences[item.key]}
                aria-label={item.label}
                onClick={() => toggle(item.key)}
                className={`inline-flex min-h-11 flex-none items-center gap-2 border border-[#3a2f14] bg-[#14110a] px-3 text-[11px] font-bold uppercase tracking-[0.14em] hover:border-[hsl(var(--gold-accent))] ${focus} ${
                  preferences[item.key] ? "text-[#ffd94d]" : "text-[#b3a888]"
                }`}
              >
                <span
                  aria-hidden="true"
                  className="relative h-[18px] w-[38px] flex-none border-2 border-black bg-[#050403] shadow-[inset_0_0_0_1px_#3a2f14]"
                >
                  <span
                    className={`absolute top-[1px] h-[12px] w-[14px] transition-[left] duration-100 ${
                      preferences[item.key]
                        ? "left-[19px] bg-[#f5b90d] shadow-[inset_0_-3px_0_#b97e04]"
                        : "left-[1px] bg-[#55504a] shadow-[inset_0_-3px_0_#33302a]"
                    }`}
                  />
                </span>
                <span
                  className={`min-w-16 text-left ${
                    preferences[item.key] ? "text-[#51e07a]" : "text-[#e2483d]"
                  }`}
                >
                  {preferences[item.key] ? "Ligado" : "Desligado"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </article>
    </div>
  );
}
