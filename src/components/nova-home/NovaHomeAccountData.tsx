import { useEffect, useState } from "react";
import {
  fetchNotificationPreferences,
  updateNotificationPreferences,
} from "@/services/customer/notification-preferences-service";
import type { NotificationPreferences } from "@/types/notification-preferences";

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--gold-accent))]";

/**
 * Meus dados da Minha Conta.
 *
 * Exemplo: nenhum dado pessoal de verdade — o exemplo não traz nome,
 * e-mail, telefone ou endereço, e dado pessoal não se inventa; as
 * preferências do exemplo são locais, só da demonstração. Conta real:
 * nome e e-mail do perfil do cliente logado (só os dele, só após o
 * login); telefone, endereço e CPF continuam só no `/perfil` e nunca
 * saem da Central. As preferências da conta real são as REAIS do
 * sistema de avisos (`notification-preferences-service`:
 * `profiles.notification_preferences` + RPC
 * `update_customer_notification_preferences`, as 4 chaves canônicas) —
 * ligar/desligar aqui salva na conta. Se a leitura falhar (ex.: a
 * migration das preferências não aplicada no ambiente), a aba avisa e
 * NÃO finge salvar: nada de estado local silencioso na conta real.
 * Avisos essenciais (pagamento, confirmação/cancelamento de pedido e
 * atraso) não têm interruptor: não podem ser desligados.
 */

type PreferenceItem<Key extends string> = {
  key: Key;
  label: string;
  description: string;
};

function PreferenceSwitchRow({
  label,
  description,
  checked,
  disabled = false,
  onToggle,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <li className="flex items-start justify-between gap-4 border-2 border-[#26200f] bg-[#0d0b07] px-4 py-4">
      <div>
        <p className="text-[15px] font-bold uppercase tracking-[0.06em] text-[#f7f1de]">
          {label}
        </p>
        <p className="mt-1 text-[14px] leading-[1.5] text-[#b3a888]">
          {description}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={onToggle}
        className={`inline-flex min-h-11 flex-none items-center gap-2 border border-[#3a2f14] bg-[#14110a] px-3 text-[11px] font-bold uppercase tracking-[0.14em] hover:border-[hsl(var(--gold-accent))] disabled:cursor-wait disabled:opacity-60 ${focus} ${
          checked ? "text-[#ffd94d]" : "text-[#b3a888]"
        }`}
      >
        <span
          aria-hidden="true"
          className="relative h-[18px] w-[38px] flex-none border-2 border-black bg-[#050403] shadow-[inset_0_0_0_1px_#3a2f14]"
        >
          <span
            className={`absolute top-[1px] h-[12px] w-[14px] transition-[left] duration-100 ${
              checked
                ? "left-[19px] bg-[#f5b90d] shadow-[inset_0_-3px_0_#b97e04]"
                : "left-[1px] bg-[#55504a] shadow-[inset_0_-3px_0_#33302a]"
            }`}
          />
        </span>
        <span
          className={`min-w-16 text-left ${
            checked ? "text-[#51e07a]" : "text-[#e2483d]"
          }`}
        >
          {checked ? "Ligado" : "Desligado"}
        </span>
      </button>
    </li>
  );
}

const EXAMPLE_ITEMS: Array<
  PreferenceItem<"productionUpdates" | "news" | "offers">
> = [
  {
    key: "productionUpdates",
    label: "Atualizações de produção",
    description: "Avisos quando o seu pedido muda de etapa na bancada.",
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

function ExamplePreferences() {
  const [preferences, setPreferences] = useState({
    productionUpdates: true,
    news: true,
    offers: false,
  });

  const toggle = (key: keyof typeof preferences) => {
    setPreferences((current) => ({ ...current, [key]: !current[key] }));
  };

  return (
    <ul className="mt-5 grid gap-4">
      {EXAMPLE_ITEMS.map((item) => (
        <PreferenceSwitchRow
          key={item.key}
          label={item.label}
          description={item.description}
          checked={preferences[item.key]}
          onToggle={() => toggle(item.key)}
        />
      ))}
    </ul>
  );
}

const REAL_ITEMS: Array<PreferenceItem<keyof NotificationPreferences>> = [
  {
    key: "production_stage_updates",
    label: "Atualizações de produção",
    description: "Avisos quando o seu pedido muda de etapa na bancada.",
  },
  {
    key: "item_shipped",
    label: "Avisos de envio",
    description:
      "Avisos quando a sua peça é despachada, com o código de rastreio.",
  },
  {
    key: "item_delivered",
    label: "Confirmações de entrega",
    description: "Avisos quando a entrega da sua peça é confirmada.",
  },
  {
    key: "marketing_emails",
    label: "Novidades e ofertas",
    description: "Novidades, coleções novas e ofertas de Coins.",
  },
];

function RealPreferences() {
  const [preferences, setPreferences] =
    useState<NotificationPreferences | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchNotificationPreferences()
      .then((loaded) => {
        if (!cancelled) setPreferences(loaded);
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const toggle = async (key: keyof NotificationPreferences) => {
    if (!preferences || saving) return;
    const previous = preferences;
    setSaveFailed(false);
    setSaving(true);
    // Otimista: o interruptor muda na hora; se salvar falhar, volta
    // ao valor persistido e o aviso aparece.
    setPreferences({ ...preferences, [key]: !preferences[key] });
    try {
      await updateNotificationPreferences({ [key]: !previous[key] });
    } catch {
      setPreferences(previous);
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  };

  if (loadFailed) {
    return (
      <p
        role="alert"
        className="mt-5 border-2 border-[#e2483d] bg-[rgba(226,72,61,0.08)] px-4 py-3 text-[14.5px] font-bold leading-[1.55] text-[#ff9d94]"
      >
        Não foi possível carregar suas preferências agora. Suas escolhas
        salvas continuam valendo — tente de novo mais tarde.
      </p>
    );
  }

  if (!preferences) {
    return (
      <p className="mt-5 text-[15px] leading-[1.55] text-[#b3a888]">
        Carregando suas preferências…
      </p>
    );
  }

  return (
    <>
      <ul className="mt-5 grid gap-4">
        {REAL_ITEMS.map((item) => (
          <PreferenceSwitchRow
            key={item.key}
            label={item.label}
            description={item.description}
            checked={preferences[item.key]}
            disabled={saving}
            onToggle={() => void toggle(item.key)}
          />
        ))}
      </ul>
      {saveFailed && (
        <p
          role="alert"
          className="mt-4 border-2 border-[#e2483d] bg-[rgba(226,72,61,0.08)] px-4 py-3 text-[14.5px] font-bold leading-[1.55] text-[#ff9d94]"
        >
          Não foi possível salvar agora — a preferência voltou ao valor
          que estava salvo.
        </p>
      )}
      <p className="mt-4 text-[14px] leading-[1.55] text-[#b3a888]">
        Avisos de pagamento, confirmação ou cancelamento de pedido e
        aviso de atraso são essenciais e não podem ser desligados.
      </p>
    </>
  );
}

export function NovaHomeAccountData({
  profile,
}: {
  profile?: { fullName: string | null; email: string | null };
} = {}) {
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
            ? "Preferências de avisos — a escolha é salva na sua conta e vale para os próximos avisos."
            : "Preferências de exemplo — a escolha só vale nesta demonstração."}
        </p>
        {profile ? <RealPreferences /> : <ExamplePreferences />}
      </article>
    </div>
  );
}
