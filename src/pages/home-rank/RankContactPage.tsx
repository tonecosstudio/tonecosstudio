import { DEPOSIT_POLICY } from "@/config/deposit-policy";
import { useState } from "react";
import { Link } from "react-router-dom";
import { AtSign, Copy, Mail } from "lucide-react";
import { rankAccountsOpen } from "@/components/home-rank/access";
import { PageTop } from "@/components/home-rank/PageTop";
import { openQuickSearch } from "@/components/home-rank/QuickSearch";
import { RankChrome } from "@/components/home-rank/RankChrome";
import { MAKER_NAME } from "@/config/brand";
import { CONTACT } from "@/config/constants";
import { PRODUCTION_TIME } from "@/config/production-time";
import { PUBLIC_ROUTES } from "@/config/routes";
import { buildSafeMailtoHref } from "@/lib/security/safe-open";

type Topic = {
  id: string;
  label: string;
  subject: string;
  message: string;
  /** Caminho mais rápido que uma conversa, quando existe. */
  shortcut?: { text: string; label: string; to: string };
};

function topics(): Topic[] {
  const accounts = rankAccountsOpen();
  return [
    {
      id: "peca",
      label: "Quero uma peça",
      subject: "Quero uma peça",
      message:
        "Oi, TONART Studio! Quero uma peça.\n\nPersonagem ou link: \nTamanho: \nCom ou sem pintura: \nCEP para entrega: ",
      shortcut: {
        text: "Pelo site o pedido já chega completo para a equipe.",
        label: "Pedir orçamento no site",
        to: PUBLIC_ROUTES.homeRankQuote,
      },
    },
    {
      id: "pedido",
      label: "Meu pedido",
      subject: "Sobre meu pedido",
      message:
        "Oi, TONART Studio! Queria saber do meu pedido.\n\nPeça: \nNome usado na compra: \nMinha dúvida: ",
      shortcut: accounts
        ? {
            text: "Na sua conta você vê a etapa da produção e o rastreio.",
            label: "Ver meus pedidos",
            to: `${PUBLIC_ROUTES.homeRankAccount}/pedidos`,
          }
        : undefined,
    },
    {
      id: "antigas",
      label: `Já comprei da ${MAKER_NAME}`,
      subject: "Registrar peças que já comprei",
      message: `Oi, TONART Studio! Já comprei da ${MAKER_NAME} e quero registrar minhas peças.\n\nPeças: \nNome ou @ que eu usava: \nAno aproximado: `,
      shortcut: accounts
        ? {
            text: "Dá para registrar todas de uma vez pelo site.",
            label: "Registrar minhas peças",
            to: PUBLIC_ROUTES.homeRankPieces,
          }
        : undefined,
    },
    {
      id: "outro",
      label: "Outro assunto",
      subject: "Contato pelo site",
      message: "Oi, TONART Studio! ",
    },
  ];
}

const QUESTIONS = [
  {
    q: "Quanto custa uma peça?",
    a: "Depende do modelo, do tamanho e do acabamento. Você escolhe no catálogo, pede o orçamento e recebe o valor sem compromisso.",
  },
  {
    q: "Preciso pagar tudo de uma vez?",
    a: "Não. Uma entrada no Pix reserva sua vaga na produção e o restante é pago com a peça pronta, no Pix ou cartão.",
  },
  {
    q: "E se eu desistir depois de pagar a entrada?",
    a: DEPOSIT_POLICY.full,
  },
  {
    q: "Quanto tempo demora?",
    a: PRODUCTION_TIME.full,
  },
  {
    q: "Quem fabrica as peças?",
    a: `A ${MAKER_NAME}. A TONART Studio é a marca da loja, e a ${MAKER_NAME} imprime, pinta e dá acabamento em cada estatueta. As entregas e os comentários que mostramos no site são de peças da ${MAKER_NAME}.`,
  },
  {
    q: "Onde vocês ficam?",
    a: `Em ${CONTACT.CITY}. Cada peça é feita sob encomenda, e o frete é confirmado no orçamento.`,
  },
  {
    q: "Posso comprar sem pintura?",
    a: "Pode. É só escolher “Sem pintura” no pedido de orçamento.",
  },
  {
    q: "E se o personagem não estiver no catálogo?",
    a: "Mande uma imagem ou o nome para a gente. Respondemos se conseguimos fazer, com valor e prazo.",
  },
  {
    q: `Comprei da ${MAKER_NAME}. Minhas peças contam?`,
    a: "Contam. Registre quais você tem e nós conferimos. Depois disso elas entram na sua estante e somam pontos no rank.",
  },
];

export default function RankContactPage() {
  const list = topics();
  const [topicId, setTopicId] = useState(list[0].id);
  const [message, setMessage] = useState(list[0].message);
  const [notice, setNotice] = useState("");
  const topic = list.find((item) => item.id === topicId)!;
  const mail = buildSafeMailtoHref(CONTACT.CONTACT_EMAIL);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setNotice("Mensagem copiada. É só colar na conversa.");
    } catch {
      setNotice("Não deu para copiar. Selecione o texto e copie.");
    }
  };

  return (
    <RankChrome
      rank="B"
      title="Contato"
      description="Fale com a TONART Studio sobre peças, pedidos e coleções."
    >
      <PageTop title="Fale com a gente" figure="B">
        <p>Escolha o assunto e já deixamos a mensagem começada para você.</p>
      </PageTop>
      <section className="hr-section" aria-labelledby="hr-talk">
        <div className="hr-wrap hr-talk">
          <div>
            <h2 id="hr-talk">Qual é o assunto?</h2>
            <div className="hr-topics" role="group" aria-label="Assunto">
              {list.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={item.id === topicId}
                  onClick={() => {
                    setTopicId(item.id);
                    setMessage(item.message);
                    setNotice("");
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {topic.shortcut && (
              <div className="hr-shortcut">
                <p>{topic.shortcut.text}</p>
                <Link className="hr-button" to={topic.shortcut.to}>
                  {topic.shortcut.label}
                </Link>
              </div>
            )}
          </div>
          <div className="hr-panel">
            <label>
              Sua mensagem
              <textarea
                rows={7}
                maxLength={1500}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
              />
            </label>
            <button
              type="button"
              className="hr-button"
              onClick={() => void copy()}
            >
              <Copy size={20} aria-hidden="true" /> Copiar mensagem
            </button>
            {notice && <p role="status">{notice}</p>}
            <div className="hr-channels">
              <a
                href={CONTACT.DIRECT_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                <AtSign size={24} aria-hidden="true" />
                <span>
                  <b>Instagram</b>
                  Cole a mensagem no direct
                </span>
              </a>
              {mail && (
                <a
                  href={`${mail}?subject=${encodeURIComponent(topic.subject)}&body=${encodeURIComponent(message)}`}
                >
                  <Mail size={24} aria-hidden="true" />
                  <span>
                    <b>E-mail</b>
                    Abre com a mensagem pronta
                  </span>
                </a>
              )}
            </div>
          </div>
        </div>
      </section>
      <section className="hr-section hr-white" aria-labelledby="hr-questions">
        <div className="hr-wrap hr-questions">
          <div>
            <h2 id="hr-questions">Talvez já esteja respondido</h2>
            <button type="button" className="hr-link" onClick={openQuickSearch}>
              Procurar um personagem no catálogo
            </button>
          </div>
          <div>
            {QUESTIONS.map((item) => (
              <details key={item.q} name="duvidas">
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </RankChrome>
  );
}
