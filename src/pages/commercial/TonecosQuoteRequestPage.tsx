import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  catalogModelDetailsPath,
  PUBLIC_ROUTES,
  TONECOS_COMMERCIAL_ROUTES,
} from "@/config/routes";
import { CatalogCopyLink } from "@/components/catalog/CatalogCopyLink";
import { CONTACT } from "@/config/constants";
import { buildSafeMailtoHref } from "@/lib/security/safe-open";
import type { PublicCatalogModel } from "@/services/catalog/public-catalog-gateway";
import { useCatalogBrowsing } from "@/services/catalog/catalog-browsing-context";
import {
  isTonartCustomerAccountsPubliclyVisible,
  isTonartPreorderEntryPubliclyVisible,
} from "@/config/tonart-launch-visibility";
import {
  quoteItemsFromSelection,
  submitCatalogQuoteRequest,
  type CatalogQuoteIntent,
} from "@/services/customer/catalog-quote-service";
import {
  getMyTonecosProfile,
  getTonecosCurrentUser,
} from "@/services/customer/tonecos-account-service";
import {
  fetchPricingSettings,
  formatCurrency,
  type DepositTiers,
} from "@/services/pricing/pricing-settings-service";
import {
  actionClass,
  CommercialPage,
  fieldClass,
  panelClass,
  secondaryClass,
} from "./CommercialPage";
import { commercialQuoteErrorText } from "./commercial-quote-error-text";
import TonecosCustomerContactSummary from "./TonecosCustomerContactSummary";
import { useTonecosSignupAvailability } from "@/hooks/auth/useTonecosSignupAvailability";

type Identity = { id: string; email: string | null };
type CustomerProfile = Awaited<ReturnType<typeof getMyTonecosProfile>>;
function quotePhone(phone: string | null): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  return /^(?:55)?[1-9][0-9]{9,10}$/.test(digits) ? digits : "";
}
function savedQuotePostalCode(profile: CustomerProfile): string {
  const address = profile.delivery_address;
  if (!address || typeof address !== "object" || Array.isArray(address))
    return "";
  const code = address.zipCode;
  return typeof code === "string" && /^[0-9]{8}$/.test(code) ? code : "";
}

/** Entrada escalonada da SSOT comercial; sem faixas, texto genérico sem valor fixo. */
function depositScheduleText(tiers: DepositTiers | null): string {
  if (!tiers) {
    return "Entrada escalonada conforme o valor da peça, só via Pix.";
  }
  return `Entrada escalonada e só via Pix: até ${formatCurrency(tiers.tier1MaxPrice)} — ${formatCurrency(tiers.tier1Amount)}; até ${formatCurrency(tiers.tier2MaxPrice)} — ${formatCurrency(tiers.tier2Amount)}; acima — ${formatCurrency(tiers.tier3Amount)}.`;
}

/** Public email contact uses the existing studio inbox, not an anonymous Supabase write. */
function guestQuoteEmailDraft(
  models: readonly PublicCatalogModel[],
): { href: string; body: string; prefilled: boolean } | null {
  const recipient = buildSafeMailtoHref(CONTACT.CONTACT_EMAIL);
  if (!recipient) return null;
  const references = models.map((model, index) => {
    const name = model.name.replace(/[\r\n]+/g, " ").slice(0, 100);
    const code = model.code.replace(/[\r\n]+/g, " ").slice(0, 80);
    return `${index + 1}. ${name} — código ${code}`;
  });
  const body = [
    "Olá, TONART! Quero solicitar um orçamento sem cadastro.",
    "",
    "Modelos selecionados:",
    ...(references.length
      ? references
      : ["Gostaria de ajuda para escolher os modelos."]),
    "",
    "Escala desejada:",
    "Acabamento:",
    "CEP para estimativa de entrega:",
    "Observações:",
    "",
    "Podem informar disponibilidade, valor e prazo? Nenhum pagamento está autorizado por este contato.",
  ].join("\n");
  const href =
    recipient +
    "?subject=" +
    encodeURIComponent("Orçamento TONART — consulta por e-mail") +
    "&body=" +
    encodeURIComponent(body);
  // Keep every model in the copyable body even when mailto URLs become too long.
  const prefilled = href.length <= 7000;
  return { href: prefilled ? href : recipient, body, prefilled };
}

export default function TonecosQuoteRequestPage() {
  const { selectedModels, setSelectedModels } = useCatalogBrowsing();
  const navigate = useNavigate();
  const guestEmailDraft = guestQuoteEmailDraft(selectedModels);
  const guestQuoteTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [guestCopyFeedback, setGuestCopyFeedback] = useState("");
  const [searchParams] = useSearchParams();
  const [user, setUser] = useState<Identity | null | undefined>(undefined);
  const [authError, setAuthError] = useState(false);
  // Owner decision 2026-12-21: once customer accounts are publicly
  // launched, the quote request lives in the customer's account and the
  // guest email draft below remains only as the pre-launch fallback while
  // accounts stay hidden.
  const accountsVisible = isTonartCustomerAccountsPubliclyVisible();
  const signupAvailabilityFromAuth = useTonecosSignupAvailability(
    accountsVisible &&
      user === null &&
      !authError &&
      selectedModels.length > 0,
  );
  const signupAvailability = accountsVisible
    ? signupAvailabilityFromAuth
    : "disabled";
  const [authAttempt, setAuthAttempt] = useState(0);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState("");
  const [profile, setProfile] = useState<CustomerProfile | null | undefined>(
    undefined,
  );
  const [profileError, setProfileError] = useState(false);
  const [profileAttempt, setProfileAttempt] = useState(0);
  const [scale, setScale] = useState<"a definir" | "1/10" | "1/6" | "outro">(
    "a definir",
  );
  const [finishing, setFinishing] = useState<
    "a definir" | "pintado" | "sem pintura"
  >("a definir");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [intent, setIntent] = useState<CatalogQuoteIntent>(() =>
    searchParams.get("tipo") === "pre-venda" &&
    isTonartPreorderEntryPubliclyVisible()
      ? "preorder"
      : "quote",
  );

  useEffect(() => {
    let active = true;
    setUser(undefined);
    setAuthError(false);
    getTonecosCurrentUser()
      .then((identity) => {
        if (active) setUser(identity);
      })
      .catch(() => {
        if (active) {
          setAuthError(true);
          setUser(null);
        }
      });
    return () => {
      active = false;
    };
  }, [authAttempt]);

  useEffect(() => {
    if (!user || authError) {
      setProfile(null);
      setProfileError(false);
      return;
    }
    let active = true;
    setProfile(undefined);
    setProfileError(false);
    getMyTonecosProfile()
      .then((value) => {
        if (active) setProfile(value);
      })
      .catch(() => {
        if (active) {
          setProfile(null);
          setProfileError(true);
        }
      });
    return () => {
      active = false;
    };
  }, [user, authError, profileAttempt]);

  const [depositTiers, setDepositTiers] = useState<DepositTiers | null>(null);

  useEffect(() => {
    // A entrada é escalonada e vive na SSOT comercial (Supabase primeiro,
    // fallback local); sem as faixas, a página descreve a entrada sem
    // fixar nenhum valor.
    let active = true;
    fetchPricingSettings()
      .then((settings) => {
        if (active) setDepositTiers(settings.depositTiers ?? null);
      })
      .catch(() => {
        if (active) setDepositTiers(null);
      });
    return () => {
      active = false;
    };
  }, []);

  async function copyGuestQuote() {
    if (!guestEmailDraft) return;
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("clipboard_unavailable");
      }
      await navigator.clipboard.writeText(guestEmailDraft.body);
      setGuestCopyFeedback(
        "Mensagem copiada. Cole no seu e-mail e envie; ela não foi enviada automaticamente.",
      );
    } catch {
      guestQuoteTextareaRef.current?.focus();
      guestQuoteTextareaRef.current?.select();
      setGuestCopyFeedback(
        "Cópia automática indisponível. O texto foi selecionado; copie manualmente e envie por e-mail.",
      );
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      busy ||
      !user ||
      !profile?.full_name?.trim() ||
      selectedModels.length === 0
    )
      return;
    setBusy(true);
    setError("");
    try {
      const items = quoteItemsFromSelection(selectedModels).map((item) => ({
        ...item,
        quantity: quantities[item.slug] ?? 1,
      }));
      const quoteId = await submitCatalogQuoteRequest(
        user.id,
        items,
        notes,
        {
          whatsapp: quotePhone(profile.whatsapp) || quotePhone(profile.phone),
          postalCode: savedQuotePostalCode(profile),
          scale,
          finishing,
        },
        intent,
      );
      setSelectedModels([]);
      navigate(TONECOS_COMMERCIAL_ROUTES.history, {
        replace: true,
        state: { sent: quoteId },
      });
    } catch (err) {
      const errorText = commercialQuoteErrorText(err);
      setError(errorText);
      if (errorText === "Sua sessão expirou. Entre novamente para continuar.") {
        // Keep the catalog selection intact while the customer signs in again.
        setUser(null);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <CommercialPage
      title="Solicitar orçamento"
      intro={
        intent === "preorder"
          ? "Escolha a pré-venda para solicitar sua peça com entrada escalonada após a confirmação do valor e do prazo. O saldo é pago na finalização."
          : "Selecione modelos do catálogo, informe as quantidades e envie sua solicitação. O estúdio analisará os itens e informará valores e prazos. Nenhum pagamento é realizado agora."
      }
    >
      <div className="max-w-3xl">
        {error && (
          <p
            role="alert"
            className="mb-5 border border-red-500/40 p-4 text-sm text-red-200"
          >
            {error}
          </p>
        )}
        {user === undefined ? (
          <p role="status">Verificando sua conta...</p>
        ) : null}
        {authError ? (
          <div role="alert" className={panelClass}>
            {accountsVisible ? (
              <>
                <p className="mb-4 text-sm text-white/70">
                  Não foi possível validar sua sessão. Entre novamente para
                  enviar sua solicitação; sua seleção continua guardada nesta
                  visita.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    className={secondaryClass}
                    onClick={() => setAuthAttempt((n) => n + 1)}
                  >
                    Tentar novamente
                  </button>
                  <Link
                    className={actionClass}
                    to={
                      TONECOS_COMMERCIAL_ROUTES.login +
                      "?next=" +
                      encodeURIComponent(TONECOS_COMMERCIAL_ROUTES.request)
                    }
                  >
                    Entrar
                  </Link>
                </div>
              </>
            ) : (
              <>
                <p className="mb-4 text-sm text-white/70">
                  Não foi possível validar sua sessão. Você ainda pode pedir o
                  orçamento por e-mail, sem criar cadastro.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    className={secondaryClass}
                    onClick={() => setAuthAttempt((n) => n + 1)}
                  >
                    Tentar novamente
                  </button>
                  {guestEmailDraft ? (
                    <a className={actionClass} href={guestEmailDraft.href}>
                      Pedir orçamento por e-mail
                    </a>
                  ) : (
                    <Link
                      className={secondaryClass}
                      to={PUBLIC_ROUTES.contact}
                    >
                      Contato por e-mail
                    </Link>
                  )}
                </div>
              </>
            )}
          </div>
        ) : user === null && selectedModels.length > 0 ? (
          accountsVisible ? (
            <div className={panelClass}>
              <p className="mb-5 text-sm leading-relaxed text-white/70">
                Os pedidos de orçamento da TONART ficam registrados na sua
                conta. Entre ou crie sua conta para enviar esta seleção e
                acompanhar a resposta do estúdio em Meus orçamentos. Sua
                seleção fica guardada nesta visita enquanto você entra ou se
                cadastra.
              </p>
              <ul className="mb-5 space-y-4 border-y border-white/10 py-4">
                {selectedModels.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <Link
                        className="font-medium text-white/90 hover:underline"
                        to={catalogModelDetailsPath(item.slug)}
                      >
                        {item.name}
                      </Link>
                      <p className="text-xs text-white/50">{item.code}</p>
                    </div>
                    <CatalogCopyLink
                      slug={item.slug}
                      className="w-full max-w-[15rem] sm:w-auto"
                    />
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-3">
                <Link
                  className={actionClass}
                  to={
                    TONECOS_COMMERCIAL_ROUTES.login +
                    "?next=" +
                    encodeURIComponent(TONECOS_COMMERCIAL_ROUTES.request)
                  }
                >
                  Entrar
                </Link>
                {signupAvailability === "enabled" && (
                  <Link
                    className={secondaryClass}
                    to={
                      TONECOS_COMMERCIAL_ROUTES.login +
                      "?mode=signup&next=" +
                      encodeURIComponent(TONECOS_COMMERCIAL_ROUTES.request)
                    }
                  >
                    Criar conta
                  </Link>
                )}
              </div>
              {signupAvailability === "disabled" && (
                <p className="mt-4 text-xs leading-5 text-white/60">
                  O cadastro de novas contas está fechado neste momento. Se
                  você já tem uma conta, entre para enviar sua solicitação.
                </p>
              )}
            </div>
          ) : (
            <div className={panelClass}>
              <p className="mb-5 text-sm leading-relaxed text-white/70">
                {guestEmailDraft
                ? "Você pode solicitar um orçamento por e-mail, sem criar conta. Em breve, a TONART terá uma área do cliente para reunir solicitações e atualizações do atendimento."
                : "O atendimento por e-mail continua disponível enquanto a nova área do cliente é preparada."}
            </p>
            {selectedModels.length > 0 && (
              <ul className="mb-5 space-y-4 border-y border-white/10 py-4">
                {selectedModels.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <Link
                        className="font-medium text-white/90 hover:underline"
                        to={catalogModelDetailsPath(item.slug)}
                      >
                        {item.name}
                      </Link>
                      <p className="text-xs text-white/50">{item.code}</p>
                    </div>
                    <CatalogCopyLink
                      slug={item.slug}
                      className="w-full max-w-[15rem] sm:w-auto"
                    />
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-3">
              {guestEmailDraft && (
                <a className={actionClass} href={guestEmailDraft.href}>
                  Pedir orçamento por e-mail
                </a>
              )}
              {isTonartCustomerAccountsPubliclyVisible() && (
                <Link
                  className={guestEmailDraft ? secondaryClass : actionClass}
                  to={
                    TONECOS_COMMERCIAL_ROUTES.login +
                    "?next=" +
                    encodeURIComponent(TONECOS_COMMERCIAL_ROUTES.request)
                  }
                >
                  Entrar
                </Link>
              )}
              {isTonartCustomerAccountsPubliclyVisible() &&
                signupAvailability === "enabled" && (
                  <Link
                    className={secondaryClass}
                    to={
                      TONECOS_COMMERCIAL_ROUTES.login +
                      "?mode=signup&next=" +
                      encodeURIComponent(TONECOS_COMMERCIAL_ROUTES.request)
                    }
                  >
                    Criar conta
                  </Link>
                )}
            </div>
            {guestEmailDraft && (
              <>
                <p className="mt-4 text-xs leading-5 text-white/60">
                  {guestEmailDraft.prefilled
                    ? "O e-mail inclui as referências selecionadas. Revise e envie a mensagem no seu aplicativo de e-mail."
                    : "A seleção é extensa para um link de e-mail preenchido. Abra seu aplicativo de e-mail e copie o texto completo abaixo; nenhuma referência será omitida."}{" "}
                  Nesta etapa, o retorno é feito por e-mail. O histórico online
                  de solicitações fará parte da futura área do cliente.
                </p>
                <details className="mt-4 border-t border-white/15 pt-4">
                  <summary className="cursor-pointer text-sm text-white/80 underline-offset-4 hover:underline">
                    Ver e copiar texto do orçamento
                  </summary>
                  <label
                    htmlFor="tonart-guest-quote-copy"
                    className="mt-4 block text-xs text-white/60"
                  >
                    Texto completo para enviar ao estúdio
                  </label>
                  <textarea
                    id="tonart-guest-quote-copy"
                    ref={guestQuoteTextareaRef}
                    readOnly
                    rows={8}
                    value={guestEmailDraft.body}
                    className={fieldClass + " mt-2 resize-y"}
                  />
                  <button
                    type="button"
                    className={secondaryClass + " mt-3"}
                    onClick={() => {
                      void copyGuestQuote();
                    }}
                  >
                    Copiar mensagem
                  </button>
                  {guestCopyFeedback && (
                    <p
                      role="status"
                      className="mt-2 text-xs leading-5 text-white/70"
                    >
                      {guestCopyFeedback}
                    </p>
                  )}
                  <p className="mt-2 text-xs leading-5 text-white/60">
                    Se seu aplicativo de e-mail não abrir, copie este texto e
                    envie para {CONTACT.CONTACT_EMAIL}. Isso não envia a
                    mensagem automaticamente.
                  </p>
                </details>
              </>
            )}
            </div>
          )
        ) : null}
        {selectedModels.length === 0 ? (
          <div className={panelClass}>
            <p className="mb-5 text-white/70">
              Nenhum modelo selecionado nesta visita.
            </p>
            <Link className={secondaryClass} to={PUBLIC_ROUTES.catalogModels}>
              Escolher modelos
            </Link>
          </div>
        ) : user && !authError && profile === undefined ? (
          <p role="status">Carregando seus dados cadastrais...</p>
        ) : user && !authError && profileError ? (
          <div role="alert" className={panelClass}>
            {accountsVisible ? (
              <>
                <p className="mb-4 text-sm text-white/70">
                  Não foi possível carregar seus dados cadastrais. Tente
                  novamente; sua seleção continua guardada nesta visita.
                </p>
                <button
                  type="button"
                  className={secondaryClass}
                  onClick={() => setProfileAttempt((n) => n + 1)}
                >
                  Tentar carregar dados
                </button>
              </>
            ) : (
              <>
                <p className="mb-4 text-sm text-white/70">
                  Não foi possível carregar seus dados. A área do cliente está
                  em preparação; você pode concluir esta solicitação por
                  e-mail.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    className={secondaryClass}
                    onClick={() => setProfileAttempt((n) => n + 1)}
                  >
                    Tentar carregar dados
                  </button>
                  {guestEmailDraft && (
                    <a className={actionClass} href={guestEmailDraft.href}>
                      Pedir orçamento por e-mail
                    </a>
                  )}
                </div>
              </>
            )}
          </div>
        ) : user && !authError && profile && !profile.full_name?.trim() ? (
          accountsVisible ? (
            <div className={panelClass}>
              <p className="mb-4 text-sm text-white/70">
                Para enviar a solicitação, complete o nome no cadastro da sua
                conta. Sua seleção continua guardada nesta visita.
              </p>
              <Link
                className={actionClass}
                to={TONECOS_COMMERCIAL_ROUTES.account}
              >
                Completar meu cadastro
              </Link>
            </div>
          ) : (
            <div className={panelClass}>
              <p className="mb-4 text-sm text-white/70">
                A área do cliente está em preparação. Para não interromper seu
                atendimento, envie esta seleção por e-mail e informe seu nome
                e contato na mensagem.
              </p>
              {guestEmailDraft ? (
                <a className={actionClass} href={guestEmailDraft.href}>
                  Pedir orçamento por e-mail
                </a>
              ) : (
                <Link className={actionClass} to={PUBLIC_ROUTES.contact}>
                  Falar com a TONART
                </Link>
              )}
            </div>
          )
        ) : user && !authError && profile ? (
          <form
            className={panelClass + " space-y-6"}
            onSubmit={(event) => {
              void submit(event);
            }}
          >
            <div>
              <h2 className="text-lg font-semibold">
                {selectedModels.length}{" "}
                {selectedModels.length === 1
                  ? "modelo selecionado"
                  : "modelos selecionados"}
              </h2>
              <p className="mt-1 text-xs text-white/55">
                Os preços serão definidos após análise da solicitação.
              </p>
            </div>
            <fieldset className="space-y-3 border-y border-white/15 py-5">
              <legend className="px-1 text-sm font-medium">
                Como deseja continuar?
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-start gap-3 border border-white/15 p-4 has-[:checked]:border-[hsl(var(--gold-accent))]">
                  <input
                    type="radio"
                    name="quote-intent"
                    value="quote"
                    checked={intent === "quote"}
                    onChange={() => setIntent("quote")}
                    className="mt-1 accent-[hsl(var(--gold-accent))]"
                  />
                  <span>
                    <span className="block text-sm font-medium">
                      Só quero o orçamento
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-white/55">
                      Sem compromisso de compra ou pagamento.
                    </span>
                  </span>
                </label>
                {isTonartPreorderEntryPubliclyVisible() && (
                  <label className="flex cursor-pointer items-start gap-3 border border-white/15 p-4 has-[:checked]:border-[hsl(var(--gold-accent))]">
                    <input
                      type="radio"
                      name="quote-intent"
                      value="preorder"
                      checked={intent === "preorder"}
                      onChange={() => setIntent("preorder")}
                      className="mt-1 accent-[hsl(var(--gold-accent))]"
                    />
                    <span>
                      <span className="block text-sm font-medium">
                        Quero fazer pré-venda
                      </span>
                      <span className="mt-1 block text-xs leading-5 text-white/55">
                        Entrada escalonada conforme o valor da peça; saldo
                        restante na finalização.
                      </span>
                    </span>
                  </label>
                )}
              </div>
              {intent === "preorder" && (
                <p className="text-xs leading-5 text-white/60">
                  Primeiro a TONART confirma o preço total e o prazo. Depois
                  você recebe os dados de pagamento, envia o comprovante da
                  entrada e acompanha a aprovação na sua conta. O saldo é
                  calculado como valor total menos a entrada.{" "}
                  {depositScheduleText(depositTiers)}
                </p>
              )}
            </fieldset>
            <ul className="space-y-3">
              {selectedModels.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center gap-4 border-b border-white/15 pb-4"
                >
                  <div className="min-w-0 flex-1">
                    <Link
                      className="font-medium text-white/90 hover:underline"
                      to={catalogModelDetailsPath(item.slug)}
                    >
                      {item.name}
                    </Link>
                    <p className="text-xs text-white/50">{item.code}</p>
                    <CatalogCopyLink
                      slug={item.slug}
                      className="mt-3 max-w-[15rem]"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs">
                    <span>Quantidade</span>
                    <input
                      aria-label={"Quantidade de " + item.name}
                      type="number"
                      min={1}
                      max={10}
                      step={1}
                      required
                      className={fieldClass + " w-20"}
                      value={quantities[item.slug] ?? 1}
                      onChange={(e) =>
                        setQuantities((before) => ({
                          ...before,
                          [item.slug]: Number(e.target.value),
                        }))
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="min-h-11 px-2 text-xs text-white/55 hover:text-white"
                    aria-label={"Remover " + item.name}
                    onClick={() =>
                      setSelectedModels((models) =>
                        models.filter((model) => model.id !== item.id),
                      )
                    }
                  >
                    Remover
                  </button>
                </li>
              ))}
            </ul>
            <TonecosCustomerContactSummary
              profile={profile}
              email={user.email}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-2 text-sm">
                <span>Escala desejada</span>
                <select
                  className={fieldClass}
                  value={scale}
                  onChange={(event) =>
                    setScale(event.target.value as typeof scale)
                  }
                >
                  <option value="a definir">A definir</option>
                  <option value="1/10">1/10 — aprox. 21 cm</option>
                  <option value="1/6">1/6 — aprox. 36 cm</option>
                  <option value="outro">
                    Outra (informar nas observações)
                  </option>
                </select>
              </label>
              <label className="block space-y-2 text-sm">
                <span>Acabamento</span>
                <select
                  className={fieldClass}
                  value={finishing}
                  onChange={(event) =>
                    setFinishing(event.target.value as typeof finishing)
                  }
                >
                  <option value="a definir">A definir</option>
                  <option value="pintado">Pintado</option>
                  <option value="sem pintura">Sem pintura</option>
                </select>
              </label>
            </div>
            <label className="block space-y-2 text-sm">
              <span>Observações (opcional)</span>
              <textarea
                className={fieldClass + " min-h-28"}
                value={notes}
                maxLength={2000}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Escala desejada, acabamento, prazo ou detalhes importantes."
              />
            </label>
            <p className="text-xs text-white/55">
              {intent === "preorder"
                ? "O pedido de pré-venda não gera cobrança imediata. O pagamento da entrada só será solicitado após confirmação do orçamento e das instruções de pagamento."
                : "O envio registra apenas a referência dos modelos e sua solicitação; não gera compra ou cobrança."}
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                className={actionClass}
                type="submit"
                disabled={!user || !profile || busy}
              >
                {busy
                  ? "Enviando..."
                  : intent === "preorder"
                    ? "Solicitar pré-venda"
                    : "Enviar solicitação"}
              </button>
              <Link className={secondaryClass} to={PUBLIC_ROUTES.catalogModels}>
                Adicionar modelos
              </Link>
            </div>
          </form>
        ) : null}
      </div>
    </CommercialPage>
  );
}
