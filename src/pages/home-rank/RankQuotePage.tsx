import { DEPOSIT_POLICY } from "@/config/deposit-policy";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FixedPrice } from "@/components/home-rank/FixedPrice";
import { CanonicalCatalogImage } from "@/components/catalog/CanonicalCatalogImage";
import { catalogModelDisplayName } from "@/components/catalog/CatalogTaxonomy";
import { RankChrome } from "@/components/home-rank/RankChrome";
import { rankAccountsOpen } from "@/components/home-rank/access";
import {
  choiceText,
  PIECE_CM,
  quoteSize,
  rememberedSize,
  SIZES,
  type SizeValue,
} from "@/components/home-rank/piece-size";
import { PageTop } from "@/components/home-rank/PageTop";
import { pieceLabel } from "@/components/home-rank/ranks";
import { CONTACT } from "@/config/constants";
import { PRODUCTION_TIME } from "@/config/production-time";
import { homeRankModelPath, PUBLIC_ROUTES } from "@/config/routes";
import { isTonartPreorderEntryPubliclyVisible } from "@/config/tonart-launch-visibility";
import { useCatalogGateway } from "@/hooks/useCatalogGateway";
import { useCollectorSession } from "@/hooks/useCollectorSession";
import {
  guestQuoteEmailDraft,
  quotePhone,
  savedQuotePostalCode,
} from "@/lib/quote-request-helpers";
import { commercialAccountErrorText } from "@/pages/commercial/commercial-account-error-text";
import { commercialQuoteErrorText } from "@/pages/commercial/commercial-quote-error-text";
import { useCatalogBrowsing } from "@/services/catalog/catalog-browsing-context";
import {
  quoteItemsFromSelection,
  submitCatalogQuoteRequest,
  type CatalogQuoteIntent,
} from "@/services/customer/catalog-quote-service";
import {
  getMyTonecosProfile,
  isTonecosLocalPreviewEnabled,
  updateMyTonecosProfile,
} from "@/services/customer/tonecos-account-service";

const DIRECT_URL = "https://ig.me/m/tonecosstudios";
const FINISHES = [
  { value: "pintado", label: "Pintada à mão" },
  { value: "sem pintura", label: "Sem pintura" },
  { value: "a definir", label: "Ainda não sei" },
] as const;

export default function RankQuotePage() {
  const queryClient = useQueryClient();
  const gateway = useCatalogGateway();
  const { selectedModels, setSelectedModels } = useCatalogBrowsing();
  const session = useCollectorSession();
  const user = session.data ?? null;
  const profile = useQuery({
    queryKey: ["quote-profile", user?.id],
    queryFn: getMyTonecosProfile,
    enabled: user !== null,
    retry: false,
  });
  const local = isTonecosLocalPreviewEnabled();

  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [size, setSize] = useState(rememberedSize);
  const [finishing, setFinishing] =
    useState<(typeof FINISHES)[number]["value"]>("pintado");
  const [notes, setNotes] = useState("");
  const [intent, setIntent] = useState<CatalogQuoteIntent>("quote");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(0);
  const [copied, setCopied] = useState("");

  // Voltar a "Pedir orçamento" depois do envio abre um pedido novo.
  const visit = useLocation().key;
  useEffect(() => setSent(0), [visit]);

  const saved = profile.data;
  useEffect(() => {
    if (!saved) return;
    setName(saved.full_name ?? "");
    setPhone(saved.phone ?? "");
  }, [saved]);

  const total = selectedModels.reduce(
    (sum, model) => sum + (quantities[model.slug] ?? 1),
    0,
  );
  const draft = guestQuoteEmailDraft(selectedModels, choiceText(size));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const wanted = quoteSize(size, notes);
    if (busy || !user || !saved || selectedModels.length === 0) return;
    setBusy(true);
    setError("");
    try {
      let current = saved;
      if (
        name.trim() !== (saved.full_name ?? "") ||
        phone.trim() !== (saved.phone ?? "")
      ) {
        try {
          await updateMyTonecosProfile({ fullName: name, phone });
          current = await getMyTonecosProfile();
        } catch (reason) {
          setError(commercialAccountErrorText(reason));
          return;
        }
      }
      if (!local) {
        await submitCatalogQuoteRequest(
          user.id,
          quoteItemsFromSelection(selectedModels).map((item) => ({
            ...item,
            quantity: quantities[item.slug] ?? 1,
          })),
          wanted.notes,
          {
            whatsapp: quotePhone(current.whatsapp) || quotePhone(current.phone),
            postalCode: savedQuotePostalCode(current),
            scale: wanted.scale,
            finishing,
          },
          intent,
        );
      }
      setSent(total);
      setSelectedModels([]);
      void queryClient.invalidateQueries({ queryKey: ["tonart-real-account"] });
      void queryClient.invalidateQueries({ queryKey: ["collector-session"] });
      window.scrollTo(0, 0);
    } catch (reason) {
      setError(commercialQuoteErrorText(reason));
    } finally {
      setBusy(false);
    }
  };

  const copyDraft = async () => {
    try {
      await navigator.clipboard.writeText(draft!.body);
      setCopied("Mensagem copiada. Cole no e-mail ou no Instagram e envie.");
    } catch {
      setCopied("Não deu para copiar. Selecione o texto e copie.");
    }
  };

  const page = (heading: string, intro: string, body?: ReactNode) => (
    <RankChrome
      rank="S"
      title="Pedir orçamento"
      description="Envie as peças que você quer e receba valor e prazo da TONART Studio."
      signedIn={user !== null}
    >
      <PageTop title={heading} figure="S">
        <p>{intro}</p>
        {sent > 0 && (
          <div className="hr-actions">
            {rankAccountsOpen() && (
              <Link className="hr-button" to={PUBLIC_ROUTES.homeRankAccount}>
                Acompanhar na minha conta
              </Link>
            )}
            <Link className="hr-link" to={PUBLIC_ROUTES.homeRankCatalog}>
              Voltar ao catálogo
            </Link>
          </div>
        )}
      </PageTop>
      {body && <section className="hr-section">{body}</section>}
    </RankChrome>
  );

  if (sent > 0) {
    return page(
      "Pedido enviado",
      `Recebemos seu pedido de ${pieceLabel(sent)}. Vamos responder com valor e prazo. Nada foi cobrado.${local ? " (Prévia local: nada foi enviado de verdade.)" : ""}`,
    );
  }
  if (selectedModels.length === 0) {
    return page(
      "Qual peça você quer?",
      "Escolha no catálogo ou conte pra gente o personagem que você imaginou.",
      <div className="hr-wrap hr-ways">
        <div className="hr-panel">
          <h2>Escolher no catálogo</h2>
          <p>Marque as peças que gostou e envie todas em um pedido só.</p>
          <Link className="hr-button" to={PUBLIC_ROUTES.homeRankCatalog}>
            Abrir o catálogo
          </Link>
        </div>
        <div className="hr-panel">
          <h2>Pedir por mensagem</h2>
          <p>
            Mande o nome, uma imagem de referência e o tamanho que você quer.
          </p>
          <a
            className="hr-button"
            href={DIRECT_URL}
            target="_blank"
            rel="noreferrer"
          >
            Falar no Instagram
          </a>
          {CONTACT.CONTACT_EMAIL && (
            <p className="hr-note">
              Ou escreva para{" "}
              <a className="hr-link" href={`mailto:${CONTACT.CONTACT_EMAIL}`}>
                {CONTACT.CONTACT_EMAIL}
              </a>
            </p>
          )}
        </div>
      </div>,
    );
  }

  return page(
    "Seu pedido de orçamento",
    `Respondemos com o valor de cada peça. A produção leva ${PRODUCTION_TIME.short} depois do pagamento, e você só paga se aprovar.`,
    <form className="hr-wrap hr-claim" onSubmit={submit}>
      <div>
        <h2>{pieceLabel(total)}</h2>
        <ul className="hr-order">
          {selectedModels.map((model) => {
            const title = catalogModelDisplayName(model);
            const quantity = quantities[model.slug] ?? 1;
            const change = (value: number) =>
              setQuantities((current) => ({ ...current, [model.slug]: value }));
            return (
              <li key={model.id}>
                <CanonicalCatalogImage
                  src={gateway?.mediaUrl(model.coverStorageKey) ?? null}
                  alt=""
                  imageClassName="hr-find-image"
                  fallbackClassName="hr-find-image"
                  fallbackLabel=""
                />
                <div>
                  <Link to={homeRankModelPath(model.slug)}>{title}</Link>
                  <span>{model.franchise}</span>
                  <FixedPrice slug={model.slug} />
                </div>
                <div
                  className="hr-stepper"
                  role="group"
                  aria-label={`Quantidade de ${title}`}
                >
                  <button
                    type="button"
                    aria-label="Diminuir"
                    disabled={quantity <= 1}
                    onClick={() => change(quantity - 1)}
                  >
                    −
                  </button>
                  <output>{quantity}</output>
                  <button
                    type="button"
                    aria-label="Aumentar"
                    disabled={quantity >= 10}
                    onClick={() => change(quantity + 1)}
                  >
                    +
                  </button>
                </div>
                <button
                  type="button"
                  className="hr-link"
                  aria-label={`Tirar ${title}`}
                  onClick={() =>
                    setSelectedModels((models) =>
                      models.filter((item) => item.id !== model.id),
                    )
                  }
                >
                  Tirar
                </button>
              </li>
            );
          })}
        </ul>
        <Link className="hr-link" to={PUBLIC_ROUTES.homeRankCatalog}>
          Adicionar mais peças
        </Link>
      </div>

      {session.isPending || (user && profile.isPending) ? (
        <p role="status">Verificando sua conta…</p>
      ) : user && saved ? (
        <div className="hr-panel">
          <h2>Como você quer?</h2>
          <label>
            Tamanho
            <select
              value={size.value}
              onChange={(event) =>
                setSize({ ...size, value: event.target.value as SizeValue })
              }
            >
              {SIZES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          {size.value === "altura" && (
            <label>
              Altura da estatueta, em cm
              <input
                required
                type="number"
                inputMode="numeric"
                min={PIECE_CM.min}
                max={PIECE_CM.max}
                placeholder="Ex.: 20"
                value={size.cm}
                onChange={(event) =>
                  setSize({ ...size, cm: event.target.value })
                }
              />
            </label>
          )}
          <p className="hr-note">
            A escala mede só o personagem em pé. A altura conta a estatueta
            inteira, com a base.
          </p>
          <div className="hr-chips" role="group" aria-label="Acabamento">
            {FINISHES.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={item.value === finishing}
                onClick={() => setFinishing(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <label>
            Detalhes (opcional)
            <textarea
              rows={3}
              maxLength={1950}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </label>
          {isTonartPreorderEntryPubliclyVisible() && (
            <label className="hr-check">
              <input
                type="checkbox"
                checked={intent === "preorder"}
                onChange={(event) =>
                  setIntent(event.target.checked ? "preorder" : "quote")
                }
              />
              <span>
                <b>Quero reservar com entrada</b>
                Depois do orçamento, você paga a entrada no Pix e o restante com
                a peça pronta. {DEPOSIT_POLICY.short}
              </span>
            </label>
          )}
          <label>
            Seu nome
            <input
              required
              maxLength={160}
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label>
            Telefone com DDD (opcional)
            <input
              type="tel"
              maxLength={40}
              autoComplete="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
            />
          </label>
          {error && (
            <p className="hr-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="hr-button" disabled={busy}>
            {busy ? "Enviando…" : "Enviar pedido de orçamento"}
          </button>
          <p className="hr-note">
            Nenhuma cobrança agora. A resposta vai para {user.email}.
          </p>
        </div>
      ) : user ? (
        <div className="hr-panel" role="alert">
          <h2>Seus dados não carregaram</h2>
          <p>As peças escolhidas continuam aqui.</p>
          <button
            type="button"
            className="hr-button"
            onClick={() => void profile.refetch()}
          >
            Tentar de novo
          </button>
        </div>
      ) : rankAccountsOpen() ? (
        <div className="hr-panel">
          <h2>Entre para enviar</h2>
          <p>
            Com a conta, você acompanha a resposta e a peça já conta para o seu
            rank quando chegar. Sua escolha fica guardada.
          </p>
          <Link
            className="hr-button"
            to={`${PUBLIC_ROUTES.homeRankAccess}?depois=${PUBLIC_ROUTES.homeRankQuote}`}
          >
            Criar conta
          </Link>
          <Link
            className="hr-link"
            to={`${PUBLIC_ROUTES.homeRankAccess}?modo=entrar&depois=${PUBLIC_ROUTES.homeRankQuote}`}
          >
            Já tenho conta
          </Link>
        </div>
      ) : (
        <div className="hr-panel">
          <h2>Envie por mensagem</h2>
          <p>
            Preparamos o texto com as peças que você escolheu. É só revisar e
            enviar.
          </p>
          {draft && (
            <>
              <a className="hr-button" href={draft.href}>
                {draft.prefilled ? "Abrir e-mail pronto" : "Abrir e-mail"}
              </a>
              <label>
                Texto do pedido
                <textarea rows={8} readOnly value={draft.body} />
              </label>
              <button
                type="button"
                className="hr-link"
                onClick={() => void copyDraft()}
              >
                Copiar texto
              </button>
              {copied && <p role="status">{copied}</p>}
            </>
          )}
          <a
            className="hr-link"
            href={DIRECT_URL}
            target="_blank"
            rel="noreferrer"
          >
            Enviar pelo Instagram
          </a>
        </div>
      )}
    </form>,
  );
}
