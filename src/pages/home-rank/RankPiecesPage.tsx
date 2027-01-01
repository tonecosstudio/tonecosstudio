import { useState, type FormEvent, type InputHTMLAttributes } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { PageTop } from "@/components/home-rank/PageTop";
import { PieceSearch } from "@/components/home-rank/PieceSearch";
import { RankChrome } from "@/components/home-rank/RankChrome";
import { SignedInOnly } from "@/components/home-rank/SignedInOnly";
import { pieceLabel } from "@/components/home-rank/ranks";
import { MAKER_NAME } from "@/config/brand";
import { PUBLIC_ROUTES } from "@/config/routes";
import { useCollectorRank } from "@/hooks/useCollectorRank";
import {
  collectorErrorText,
  submitPieceClaim,
  type ContactChannel,
  type NewClaimItem,
} from "@/services/collector/collector-service";

const CHANNELS: Record<
  ContactChannel,
  { label: string; hint: string; input: InputHTMLAttributes<HTMLInputElement> }
> = {
  // O tipo do campo abre o teclado certo no celular e deixa o aparelho preencher.
  whatsapp: {
    label: "WhatsApp",
    hint: "Número com DDD",
    input: { type: "tel", autoComplete: "tel" },
  },
  instagram: {
    label: "Instagram",
    hint: "Seu @ na época",
    input: { autoCapitalize: "none", autoCorrect: "off", spellCheck: false },
  },
  email: {
    label: "E-mail",
    hint: "E-mail que você usava",
    input: { type: "email", autoComplete: "email" },
  },
  other: { label: "Outro", hint: "Loja, evento, indicação", input: {} },
};
const FIRST_YEAR = 2017;
const MAX_ITEMS = 60;
const YEARS = Array.from(
  { length: new Date().getFullYear() - FIRST_YEAR + 1 },
  (_, index) => new Date().getFullYear() - index,
);

function ClaimForm() {
  const queryClient = useQueryClient();
  const { rank } = useCollectorRank();
  const [items, setItems] = useState<Array<NewClaimItem & { key: number }>>([]);
  const [channel, setChannel] = useState<ContactChannel>("whatsapp");
  const [contact, setContact] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(0);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (items.length === 0) {
      setError("Adicione pelo menos uma peça antes de enviar.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await submitPieceClaim({
        contactChannel: channel,
        contactValue: contact.trim(),
        note: note.trim(),
        items: items.map(({ title, modelSlug, approxYear }) => ({
          title,
          modelSlug,
          approxYear,
        })),
      });
      await queryClient.invalidateQueries({ queryKey: ["my-collector-card"] });
      setSent(items.length);
      window.scrollTo(0, 0);
    } catch (reason) {
      setError(collectorErrorText(reason));
    } finally {
      setBusy(false);
    }
  };

  return (
    <RankChrome
      rank={rank}
      title="Registrar minhas peças"
      description={`Registre as peças que você comprou da ${MAKER_NAME}.`}
      signedIn
    >
      <PageTop
        title={sent ? "Registro enviado" : "Traga sua coleção para o card"}
        figure="D"
      >
        <p>
          {sent
            ? `Vamos conferir ${pieceLabel(sent)} com nosso histórico. Quando estiver pronto, elas aparecem na sua estante e somam pontos.`
            : `Diga quais peças da ${MAKER_NAME} você já tem. Nós conferimos com o histórico e elas entram no seu rank.`}
        </p>
        {sent > 0 && (
          <Link className="hr-button hr-gap" to={PUBLIC_ROUTES.homeRankAccount}>
            Ver minha conta
          </Link>
        )}
      </PageTop>
      {!sent && (
        <section className="hr-section">
          <form className="hr-wrap hr-claim" onSubmit={submit}>
            <div>
              <h2>Suas peças</h2>
              {items.length < MAX_ITEMS && (
                <PieceSearch
                  onAdd={(item) => {
                    setError("");
                    setItems((current) => [
                      ...current,
                      { ...item, key: Date.now() },
                    ]);
                  }}
                />
              )}
              {items.length > 0 && (
                <ul className="hr-claim-items" aria-label="Peças adicionadas">
                  {items.map((item) => (
                    <li key={item.key}>
                      <strong>{item.title}</strong>
                      <label>
                        <span>Ano</span>
                        <select
                          aria-label={`Ano aproximado de ${item.title}`}
                          value={item.approxYear ?? ""}
                          onChange={(event) =>
                            setItems((current) =>
                              current.map((entry) =>
                                entry.key === item.key
                                  ? {
                                      ...entry,
                                      approxYear: event.target.value
                                        ? Number(event.target.value)
                                        : null,
                                    }
                                  : entry,
                              ),
                            )
                          }
                        >
                          <option value="">Não lembro</option>
                          {YEARS.map((value) => (
                            <option key={value}>{value}</option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        className="hr-link"
                        aria-label={`Tirar ${item.title}`}
                        onClick={() =>
                          setItems((current) =>
                            current.filter((entry) => entry.key !== item.key),
                          )
                        }
                      >
                        Tirar
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="hr-panel">
              <h2>Como você comprava?</h2>
              <p>É por esse contato que achamos seus pedidos antigos.</p>
              <div
                className="hr-chips"
                role="group"
                aria-label="Canal de compra"
              >
                {(Object.keys(CHANNELS) as ContactChannel[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={key === channel}
                    onClick={() => setChannel(key)}
                  >
                    {CHANNELS[key].label}
                  </button>
                ))}
              </div>
              <label>
                {CHANNELS[channel].hint}
                <input
                  required
                  minLength={3}
                  maxLength={160}
                  value={contact}
                  onChange={(event) => setContact(event.target.value)}
                  {...CHANNELS[channel].input}
                />
              </label>
              <label>
                Algo que ajude a identificar? (opcional)
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
              </label>
              {error && (
                <p className="hr-error" role="alert">
                  {error}
                </p>
              )}
              <button type="submit" className="hr-button" disabled={busy}>
                {busy
                  ? "Enviando…"
                  : items.length
                    ? `Enviar ${pieceLabel(items.length)}`
                    : "Enviar registro"}
              </button>
              <p className="hr-note">
                Prefere mandar foto da estante?{" "}
                <a
                  className="hr-link"
                  href="https://ig.me/m/tonecosstudios"
                  target="_blank"
                  rel="noreferrer"
                >
                  Envie no Instagram
                </a>
              </p>
            </div>
          </form>
        </section>
      )}
    </RankChrome>
  );
}

export default function RankPiecesPage() {
  return <SignedInOnly>{() => <ClaimForm />}</SignedInOnly>;
}
