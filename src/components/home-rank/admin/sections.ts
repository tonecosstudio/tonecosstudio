import {
  Boxes,
  Calculator,
  ClipboardCheck,
  Coins,
  Gauge,
  History,
  Layers,
  Package,
  SlidersHorizontal,
  UsersRound,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { PUBLIC_ROUTES } from "@/config/routes";

/** As telas do painel: nome, para que servem e onde aparecem no menu. */
export const SECTIONS = {
  hoje: {
    label: "Hoje",
    intro: "O que depende de você agora.",
    icon: Gauge,
    group: "Dia a dia",
  },
  pedidos: {
    label: "Pedidos",
    intro: "Do orçamento à entrega.",
    icon: Package,
    group: "Dia a dia",
  },
  clientes: {
    label: "Clientes",
    intro: "Quem comprou, quem falta pagar e quem sumiu.",
    icon: UsersRound,
    group: "Dia a dia",
  },
  registros: {
    label: "Registros",
    intro: "Peças de clientes antigos e pedidos de coleção.",
    icon: ClipboardCheck,
    group: "Dia a dia",
  },
  antigas: {
    label: "Vendas antigas",
    intro: "Quem comprou antes do site, o que falta entregar e as reclamações.",
    icon: History,
    group: "Dia a dia",
  },
  catalogo: {
    label: "Catálogo",
    intro: "Encontre, oculte, corrija o nome ou destaque qualquer modelo.",
    icon: Boxes,
    group: "Loja",
  },
  colecoes: {
    label: "Coleções",
    intro: "Escolha os personagens, o mês de cada um e acompanhe as entregas.",
    icon: Layers,
    group: "Loja",
  },
  coins: {
    label: "Coins",
    intro: "Quanto está com os clientes, quem tem e tudo que entrou e saiu.",
    icon: Coins,
    group: "Loja",
  },
  calculadora: {
    label: "Calculadora",
    intro: "Do preço no Pix para o cartão, parcela por parcela.",
    icon: Calculator,
    group: "Ajustes",
  },
  regras: {
    label: "Regras",
    intro:
      "Pagamento, entrada, Coins, ranks e coleções. Vale para o site inteiro.",
    icon: SlidersHorizontal,
    group: "Ajustes",
  },
  ferramentas: {
    label: "Ferramentas",
    intro: "Trabalhos de catálogo e de campanha que não são do dia a dia.",
    icon: Wrench,
    group: "Ajustes",
  },
} as const satisfies Record<
  string,
  { label: string; intro: string; icon: LucideIcon; group: string }
>;

export type AdminSection = keyof typeof SECTIONS;
export const SECTION_ORDER = Object.keys(SECTIONS) as AdminSection[];
export const SECTION_GROUPS = [
  ...new Set(SECTION_ORDER.map((key) => SECTIONS[key].group)),
];

export const adminPath = (section: AdminSection) =>
  section === "hoje"
    ? PUBLIC_ROUTES.homeRankAdmin
    : `${PUBLIC_ROUTES.homeRankAdmin}/${section}`;
