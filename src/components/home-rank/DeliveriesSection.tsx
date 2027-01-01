import { MAKER_NAME } from "@/config/brand";
import { approvedTestimonials } from "@/services/content/approved-testimonials";

const HIGHLIGHTS_URL =
  "https://www.instagram.com/stories/highlights/18050955766528330/";

/**
 * Fotos reais do destaque "Entregues", recortadas sem os adesivos do story.
 * `piece` liga a foto ao comentário de quem comprou aquela mesma peça.
 */
const PHOTOS = [
  {
    file: "kratos.webp",
    caption: "Kratos, 37 cm, escala 1/6",
    alt: "Estatueta do Kratos erguendo o machado",
    position: "70% 0%",
    piece: "Kratos",
  },
  {
    file: "thundercats.webp",
    caption: "Os vilões dos ThunderCats",
    alt: "Cinco vilões dos ThunderCats, com Mumm-Ra ao centro",
    position: "50% 50%",
    piece: "ThunderCats · os vilões",
  },
  {
    file: "hulk.webp",
    caption: "Hulk, escala 1/4",
    alt: "Hulk gigante rugindo sobre base de pedra",
    position: "50% 0%",
  },
  {
    file: "diorama.webp",
    caption: "Wolverine e Dentes-de-Sabre",
    alt: "Cliente segurando o diorama de Wolverine contra Dentes-de-Sabre",
    position: "50% 20%",
    piece: "Diorama Wolverine vs Dentes-de-Sabre",
  },
  {
    file: "lotr.webp",
    caption: "O Senhor dos Anéis",
    alt: "Gimli, Legolas e Gollum na casa do cliente",
    position: "60% 30%",
  },
  {
    file: "sauron.webp",
    caption: "Sauron",
    alt: "Sauron de armadura negra sobre base de caveiras",
    position: "50% 5%",
  },
];

/** Página de mangá: cada entrega é um quadro, cada cliente fala num balão. */
export function DeliveriesSection() {
  return (
    <section
      id="entregas"
      className="hr-section hr-white"
      aria-labelledby="hr-deliveries"
    >
      <div className="hr-wrap">
        <div className="hr-head">
          <div>
            <h2 id="hr-deliveries">Já estão na estante de alguém</h2>
            <p>
              Peças entregues pela {MAKER_NAME}, que fabrica as estatuetas da
              TONART Studio.
            </p>
          </div>
          <a
            className="hr-link"
            href={HIGHLIGHTS_URL}
            target="_blank"
            rel="noreferrer"
          >
            Ver entregas da {MAKER_NAME} no Instagram
          </a>
        </div>
        <ul className="hr-manga">
          {PHOTOS.map((photo) => {
            const quote = approvedTestimonials.find(
              (item) => item.piece === photo.piece,
            );
            return (
              <li key={photo.file}>
                <figure>
                  <img
                    src={`/home-rank/${photo.file}`}
                    alt={photo.alt}
                    loading="lazy"
                    style={{ objectPosition: photo.position }}
                  />
                  <figcaption>{photo.caption}</figcaption>
                </figure>
                {quote && (
                  <blockquote>
                    <p>{quote.quote}</p>
                    <cite>{quote.name ?? "Cliente, no Instagram"}</cite>
                  </blockquote>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
