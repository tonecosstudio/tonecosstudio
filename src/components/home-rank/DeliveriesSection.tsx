import { approvedTestimonials } from "@/services/content/approved-testimonials";

const HIGHLIGHTS_URL =
  "https://www.instagram.com/stories/highlights/18050955766528330/";

/** Fotos reais do destaque "Entregues", recortadas sem os adesivos do story. */
const PHOTOS = [
  { file: "kratos.webp", caption: "Kratos, 37 cm, escala 1/6", alt: "Estatueta do Kratos erguendo o machado", position: "70% 0%" },
  { file: "estante.webp", caption: "Uma estante só de Tonart", alt: "Estante de um cliente com várias estatuetas", position: "50% 50%" },
  { file: "hulk.webp", caption: "Hulk, escala 1/4", alt: "Hulk gigante rugindo sobre base de pedra", position: "50% 30%" },
  { file: "flash.webp", caption: "Flash", alt: "Estatueta do Flash sobre base com raios dourados", position: "50% 0%" },
  { file: "lotr.webp", caption: "O Senhor dos Anéis", alt: "Gimli, Legolas e Gollum na casa do cliente", position: "60% 40%" },
  { file: "sauron.webp", caption: "Sauron", alt: "Sauron de armadura negra sobre base de caveiras", position: "50% 60%" },
];

/** Página de mangá: cada entrega é um quadro, cada cliente fala num balão. */
export function DeliveriesSection() {
  // Quem falou do Kratos fica no quadro do Kratos; os demais, nos quadros livres.
  const free = ["estante.webp", "lotr.webp"];
  const quotes = approvedTestimonials.slice(0, 3).flatMap((item) => {
    const photo = item.piece === "Kratos" ? "kratos.webp" : free.shift();
    return photo ? [{ ...item, photo }] : [];
  });
  return (
    <section id="entregas" className="hr-section hr-white" aria-labelledby="hr-deliveries">
      <div className="hr-wrap">
        <div className="hr-head">
          <h2 id="hr-deliveries">Já estão na estante de alguém</h2>
          <a className="hr-link" href={HIGHLIGHTS_URL} target="_blank" rel="noreferrer">
            Ver entregas no Instagram
          </a>
        </div>
        <ul className="hr-manga">
          {PHOTOS.map((photo) => {
            const quote = quotes.find((item) => item.photo === photo.file);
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
                    <cite>{quote.name ? `${quote.name}, ${quote.piece}` : quote.piece}</cite>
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
