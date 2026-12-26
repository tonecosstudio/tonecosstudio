import {
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useNavigate } from "react-router-dom";
import { Package, Search, UserRound, type LucideIcon } from "lucide-react";
import {
  homeRankAdminCustomerPath,
  homeRankAdminOrderPath,
} from "@/config/routes";
import type { Desk } from "@/hooks/useDesk";
import type { DeskCustomers } from "@/hooks/useDeskCustomers";
import {
  CUSTOMER_STATUS,
  findCustomers,
  matches,
} from "@/services/admin/desk/customers";
import { laneOf, laneTag } from "@/services/admin/desk/order-lanes";
import { nameOf } from "./parts";
import { adminPath, SECTION_ORDER, SECTIONS } from "./sections";

type Hit = {
  key: string;
  to: string;
  icon: LucideIcon;
  title: string;
  detail: string;
};
const LIMIT = 5;

/** Uma busca para pedidos, clientes e telas do painel. Abre com Ctrl+K ou "/". */
export function AdminSearch({
  desk,
  customers,
}: {
  desk: Desk;
  customers: DeskCustomers;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [search, setSearch] = useState("");
  const [at, setAt] = useState(0);
  const query = useDeferredValue(search.trim());
  const navigate = useNavigate();
  const list = useId();

  useEffect(() => {
    const open = (event: globalThis.KeyboardEvent) => {
      const typing = (event.target as HTMLElement).closest?.(
        "input, textarea, select, [contenteditable]",
      );
      const shortcut =
        (event.key.toLowerCase() === "k" && (event.ctrlKey || event.metaKey)) ||
        (event.key === "/" && !typing);
      if (
        !shortcut ||
        dialog.current?.open ||
        document.querySelector("dialog[open]")
      )
        return;
      event.preventDefault();
      dialog.current?.showModal();
    };
    addEventListener("keydown", open);
    return () => removeEventListener("keydown", open);
  }, []);

  const hits = useMemo((): Hit[] => {
    const screens = SECTION_ORDER.filter(
      (key) =>
        !query ||
        matches(`${SECTIONS[key].label} ${SECTIONS[key].intro}`, query),
    ).map(
      (key): Hit => ({
        key,
        to: adminPath(key),
        icon: SECTIONS[key].icon,
        title: SECTIONS[key].label,
        detail: SECTIONS[key].intro,
      }),
    );
    if (!query) return screens;
    const people = findCustomers(customers.views, {
      search: query,
      status: null,
      rank: null,
      coins: "any",
    }).map(
      (view): Hit => ({
        key: view.customer.id,
        to: homeRankAdminCustomerPath(view.customer.id),
        icon: UserRound,
        title: view.label,
        detail: `Cliente, ${CUSTOMER_STATUS[view.status].label.toLowerCase()}`,
      }),
    );
    const orders = desk.list
      .filter((order) =>
        matches(
          `${order.title} ${nameOf(order)} ${order.customerEmail} ${order.id} ${order.trackingCode ?? ""}`,
          query,
        ),
      )
      .map(
        (order): Hit => ({
          key: order.id,
          to: homeRankAdminOrderPath(order.id),
          icon: Package,
          title: order.title,
          detail: `Pedido de ${nameOf(order)}, ${laneTag(laneOf(order)).toLowerCase()}`,
        }),
      );
    return [
      ...people.slice(0, LIMIT),
      ...orders.slice(0, LIMIT),
      ...screens.slice(0, 3),
    ];
  }, [query, customers.views, desk.list]);

  const go = (hit: Hit | undefined) => {
    if (!hit) return;
    dialog.current?.close();
    void navigate(hit.to);
  };
  const press = (event: KeyboardEvent) => {
    if (event.key === "Enter") {
      event.preventDefault();
      go(hits[at]);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setAt((current) =>
        hits.length === 0
          ? 0
          : (current + (event.key === "ArrowDown" ? 1 : hits.length - 1)) %
            hits.length,
      );
    }
  };

  return (
    <>
      <button
        type="button"
        className="ad-find"
        onClick={() => dialog.current?.showModal()}
      >
        <Search size={20} strokeWidth={2.5} aria-hidden="true" />
        <span>
          Buscar<span className="ad-find-more"> pedido, cliente ou tela</span>
        </span>
        <kbd>Ctrl K</kbd>
      </button>
      <dialog
        ref={dialog}
        className="ad-palette"
        aria-label="Buscar no painel"
        onClose={() => {
          setSearch("");
          setAt(0);
        }}
        onClick={(event) =>
          event.target === event.currentTarget && dialog.current?.close()
        }
      >
        <div>
          <label>
            <Search size={24} strokeWidth={2.5} aria-hidden="true" />
            <span className="sr-only">Buscar no painel</span>
            <input
              autoFocus
              role="combobox"
              aria-expanded="true"
              aria-controls={list}
              aria-activedescendant={hits[at] ? `${list}-${at}` : undefined}
              autoComplete="off"
              placeholder="Nome, peça, telefone, número ou rastreio"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setAt(0);
              }}
              onKeyDown={press}
            />
            <button
              type="button"
              className="hr-link"
              onClick={() => dialog.current?.close()}
            >
              Fechar
            </button>
          </label>
          <ul id={list} role="listbox" aria-label="Resultados">
            {hits.map((hit, index) => {
              const Icon = hit.icon;
              return (
                // Quem usa teclado navega pelo campo; o clique é o atalho do mouse.
                <li
                  key={hit.key}
                  id={`${list}-${index}`}
                  role="option"
                  aria-selected={index === at}
                  onMouseMove={() => setAt(index)}
                  onClick={() => go(hit)}
                  onKeyDown={press}
                >
                  <Icon size={22} aria-hidden="true" />
                  <span>
                    <strong>{hit.title}</strong>
                    {hit.detail}
                  </span>
                </li>
              );
            })}
          </ul>
          {hits.length === 0 && <p>Nada encontrado para “{query}”.</p>}
        </div>
      </dialog>
    </>
  );
}
