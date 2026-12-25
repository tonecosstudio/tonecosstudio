import { Link } from "react-router-dom";
import { Lock } from "lucide-react";
import { CanonicalCatalogImage } from "@/components/catalog/CanonicalCatalogImage";
import { homeRankModelPath } from "@/config/routes";
import { useCatalogGateway } from "@/hooks/useCatalogGateway";
import {
  monthOf,
  monthShort,
  type CollectionItem,
  type Month,
  type ScheduledItem,
} from "@/services/collections/collection-calendar";

/** Os personagens da coleção, um por mês. Os do plano escolhido acendem. */
export function CollectionCalendar({
  items,
  schedule = [],
  compact = false,
}: {
  items: readonly CollectionItem[];
  schedule?: readonly ScheduledItem<CollectionItem>[];
  /** Sem links nem nomes, para caber ao lado dos planos na home. */
  compact?: boolean;
}) {
  const gateway = useCatalogGateway();
  const now = monthOf(new Date());
  const mine = new Map<string, [number, Month]>(
    schedule.map(({ item, month }, index) => [item.id, [index + 1, month]]),
  );
  return (
    <ol
      className="hr-calendar"
      data-compact={compact}
      data-picking={schedule.length > 0}
    >
      {items.map((item) => {
        const order = mine.get(item.id);
        const src = gateway?.mediaUrl(item.coverStorageKey) ?? null;
        const title = item.hiddenNow ? "Segredo" : (item.name ?? "A revelar");
        const when =
          item.month === null
            ? order
              ? monthShort(order[1])
              : `Peça ${item.position}`
            : item.month === now
              ? compact
                ? "Agora"
                : "Neste mês"
              : monthShort(item.month);
        const face = (
          <>
            <span className="hr-slot-month" data-now={item.month === now}>
              {when}
            </span>
            <span className="hr-slot-art">
              {src ? (
                <CanonicalCatalogImage
                  src={src}
                  alt=""
                  imageClassName="h-full w-full object-cover"
                  fallbackLabel=""
                  fallbackClassName="hr-no-art"
                  fallbackIcon={
                    <b aria-hidden="true">{item.name?.slice(0, 1) ?? "?"}</b>
                  }
                />
              ) : item.hiddenNow ? (
                <Lock size={36} strokeWidth={2.5} aria-hidden="true" />
              ) : (
                <b aria-hidden="true">
                  {item.name ? item.name.slice(0, 1) : "?"}
                </b>
              )}
              {order && (
                <i>
                  <span className="sr-only">No seu plano, peça </span>
                  {order[0]}
                </i>
              )}
            </span>
            <strong>{title}</strong>
            {!compact &&
              order &&
              item.month !== null &&
              order[1] !== item.month && (
                <small>Para você em {monthShort(order[1])}</small>
              )}
          </>
        );
        return (
          <li
            key={item.id}
            data-in={Boolean(order)}
            data-kind={item.hiddenNow ? "secret" : item.name ? "known" : "open"}
          >
            {!compact && item.modelSlug ? (
              <Link to={homeRankModelPath(item.modelSlug)}>{face}</Link>
            ) : (
              <div>{face}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
