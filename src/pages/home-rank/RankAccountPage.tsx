import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Coins,
  Ellipsis,
  Gauge,
  House,
  Layers,
  Library,
  LogOut,
  Package,
  Trophy,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { CoinsPanel } from "@/components/home-rank/account/CoinsPanel";
import { orderView } from "@/components/home-rank/account/order-status";
import { Overview } from "@/components/home-rank/account/Overview";
import {
  OrdersPanel,
  RankPanel,
  ShelfPanel,
} from "@/components/home-rank/account/Panels";
import { NoticesPanel } from "@/components/home-rank/account/NoticesPanel";
import { ProfilePanel } from "@/components/home-rank/account/ProfilePanel";
import {
  accountPath,
  type AccountSection,
} from "@/components/home-rank/account/sections";
import { CollectionsPanel } from "@/components/home-rank/account/CollectionsPanel";
import { OrderDetail } from "@/components/home-rank/account/OrderDetail";
import { RankUp } from "@/components/home-rank/account/RankUp";
import { RankChrome } from "@/components/home-rank/RankChrome";
import { rankInfo } from "@/components/home-rank/ranks";
import { SignedInOnly } from "@/components/home-rank/SignedInOnly";
import { PUBLIC_ROUTES } from "@/config/routes";
import { useAccountData, type AccountData } from "@/hooks/useAccountData";
import { useNotices } from "@/hooks/useNotices";
import type { CollectorSession } from "@/hooks/useCollectorSession";
import { hasTonecosAdminAccess } from "@/services/auth/tonecos-admin-access";
import { signOutTonecosAccount } from "@/services/customer/tonecos-account-service";
import "@/components/home-rank/account/account.css";

const SECTIONS: Record<
  AccountSection,
  {
    label: string;
    title: string;
    intro: string;
    icon: LucideIcon;
    view: (data: AccountData) => ReactNode;
  }
> = {
  inicio: {
    label: "Início",
    title: "",
    intro: "",
    icon: House,
    view: (data) => <Overview data={data} />,
  },
  pedidos: {
    label: "Pedidos",
    title: "Meus pedidos",
    intro: "Valor, pagamento e etapa de cada peça que você pediu.",
    icon: Package,
    view: (data) => <OrdersPanel data={data} />,
  },
  colecoes: {
    label: "Coleções",
    title: "Minhas coleções",
    intro: "Suas assinaturas: pagamento, próxima peça e o que já chegou.",
    icon: Layers,
    view: (data) => <CollectionsPanel data={data} />,
  },
  estante: {
    label: "Estante",
    title: "Minha estante",
    intro: "As peças que você já recebeu. Cada uma soma pontos no seu rank.",
    icon: Library,
    view: (data) => <ShelfPanel data={data} />,
  },
  rank: {
    label: "Rank",
    title: "Meu rank",
    intro: "Onde você está e o que vem a seguir.",
    icon: Trophy,
    view: (data) => <RankPanel data={data} />,
  },
  coins: {
    label: "Coins",
    title: "Meus Coins",
    intro: "Cada Coin vale R$ 1 de desconto na próxima peça.",
    icon: Coins,
    view: (data) => <CoinsPanel data={data} />,
  },
  avisos: {
    label: "Avisos",
    title: "Avisos",
    intro: "O que mudou nos seus pedidos e coleções.",
    icon: Bell,
    view: () => <NoticesPanel />,
  },
  dados: {
    label: "Meus dados",
    title: "Meus dados",
    intro: "Entrega, contato e senha.",
    icon: UserRound,
    view: (data) => <ProfilePanel data={data} />,
  },
};
const ORDER = Object.keys(SECTIONS) as AccountSection[];
/** As que ficam sempre à vista no celular; as outras abrem em "Mais". */
const MAIN = ORDER.slice(0, 3);
const MORE = ORDER.slice(3);

function Account({
  session,
  section,
  order,
}: {
  session: CollectorSession;
  section: AccountSection;
  order?: string;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const data = useAccountData(session);
  const admin = useQuery({
    queryKey: ["rank-is-admin", session.id],
    queryFn: () => (data.example ? true : hasTonecosAdminAccess()),
    retry: false,
    staleTime: 5 * 60_000,
  });
  const [leaving, setLeaving] = useState(false);
  // No celular só cabem as três principais: o resto abre em "Mais".
  const [more, setMore] = useState(false);
  const menu = useRef<HTMLElement>(null);
  useEffect(() => {
    setMore(false);
    window.scrollTo(0, 0);
  }, [section, order]);
  useEffect(() => {
    if (!more) return;
    const close = (event: Event) => {
      if (
        event instanceof KeyboardEvent
          ? event.key === "Escape"
          : !menu.current?.contains(event.target as Node)
      )
        setMore(false);
    };
    addEventListener("keydown", close);
    addEventListener("pointerdown", close);
    return () => {
      removeEventListener("keydown", close);
      removeEventListener("pointerdown", close);
    };
  }, [more]);
  const { title, intro, view } = SECTIONS[section];
  const { unread } = useNotices();
  const counts: Partial<Record<AccountSection, number>> = {
    pedidos: data.account.data?.orders.filter((order) => !orderView(order).done)
      .length,
    estante: data.shelf.length,
    avisos: unread,
    coins: data.account.data?.coinsBalance,
  };

  const item = (key: AccountSection) => {
    const Icon = SECTIONS[key].icon;
    return (
      <Link
        key={key}
        to={accountPath(key)}
        aria-current={key === section ? "page" : undefined}
        onClick={() => setMore(false)}
      >
        <Icon size={20} aria-hidden="true" />
        {SECTIONS[key].label}
        {counts[key] ? (
          <span>{counts[key]!.toLocaleString("pt-BR")}</span>
        ) : null}
      </Link>
    );
  };

  const signOut = async () => {
    setLeaving(true);
    try {
      await signOutTonecosAccount();
      queryClient.clear();
      navigate(PUBLIC_ROUTES.homeRank);
    } finally {
      setLeaving(false);
    }
  };

  return (
    <RankChrome
      rank={data.rank}
      title={title || "Minha conta"}
      description="Seu card, suas peças e seus pedidos na TONART Studio."
      signedIn
      inAccount
    >
      <RankUp
        userId={session.id}
        ready={data.card.isSuccess}
        rank={data.rank}
        name={session.name}
        pieces={data.shelf.length}
        points={data.points}
        pointsRules={data.settings.points}
        coinsRules={data.coinsRules}
      />
      <div className="ac">
        <aside className="ac-side">
          <div className="ac-id">
            <b data-rank={data.rank}>{data.rank}</b>
            <p>
              <strong>{session.name || "Colecionador"}</strong>
              {rankInfo(data.rank).level}
            </p>
          </div>
          <nav ref={menu} aria-label="Minha conta">
            {MAIN.map(item)}
            <button
              type="button"
              className="ac-more"
              aria-expanded={more}
              aria-controls="ac-more"
              data-on={MORE.includes(section)}
              onClick={() => setMore((open) => !open)}
            >
              <Ellipsis size={20} aria-hidden="true" />
              Mais
            </button>
            <div id="ac-more" data-open={more}>
              {MORE.map(item)}
              {admin.data && (
                <Link to={PUBLIC_ROUTES.homeRankAdmin}>
                  <Gauge size={20} aria-hidden="true" />
                  Painel da loja
                </Link>
              )}
              <button
                type="button"
                disabled={leaving}
                onClick={() => void signOut()}
              >
                <LogOut size={20} aria-hidden="true" />
                Sair
              </button>
            </div>
          </nav>
          {data.example && <p className="ac-demo">Dados de exemplo</p>}
        </aside>
        <div className="ac-main">
          {title && !order && (
            <header className="ac-title">
              <h1>{title}</h1>
              <p>{intro}</p>
            </header>
          )}
          {order ? (
            <OrderDetail key={order} id={order} data={data} />
          ) : (
            view(data)
          )}
        </div>
      </div>
    </RankChrome>
  );
}

export default function RankAccountPage() {
  const { secao, pedido } = useParams<{ secao?: string; pedido?: string }>();
  const section = (pedido ? "pedidos" : (secao ?? "inicio")) as AccountSection;
  if (!ORDER.includes(section) || secao === "inicio") {
    return <Navigate to={PUBLIC_ROUTES.homeRankAccount} replace />;
  }
  return (
    <SignedInOnly>
      {(session) => (
        <Account session={session} section={section} order={pedido} />
      )}
    </SignedInOnly>
  );
}
