/**
 * Depoimentos aprovados para a Home — manifesto, como o de renders
 * aprovados (public-render-approvals.json).
 *
 * Transcritos literalmente do concept da Home (carrossel "Quem recebeu,
 * recomenda", seção Entregas), verificados por inspeção do artefato em
 * 2026-12-07. Fonte original: destaques do Instagram da loja. Só o
 * primeiro nome é publicado; sem nome, exibe "Depoimento de cliente".
 * Não inventar nome nem peça: os dois primeiros slides não têm nome na
 * fonte, e Adegmar/Brunna não têm peça específica. Sem foto: fotos só
 * entram pelo manifesto de renders aprovados. Zero registros = a seção
 * não renderiza.
 */
import manifest from "./approved-testimonials.json";

export type ApprovedTestimonial = {
  name: string | null;
  piece: string;
  quote: string;
};

export const approvedTestimonials: readonly ApprovedTestimonial[] = (
  manifest as { testimonials: ApprovedTestimonial[] }
).testimonials;
