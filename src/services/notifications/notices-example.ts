import type { UserNotificationCenterItem } from "@/types/notifications";

/** Avisos fictícios da conta de exemplo. Só no build de desenvolvimento. */
const ago = (hours: number) =>
  new Date(Date.now() - hours * 3_600_000).toISOString();
const notice = (
  id: string,
  hours: number,
  type: string,
  title: string,
  message: string,
  action_url: string,
  is_read = false,
): UserNotificationCenterItem => ({
  id,
  user_id: "marina",
  type,
  priority: "medium",
  title,
  message,
  action_url,
  is_read,
  created_at: ago(hours),
});
const build = () => [
  notice(
    "n1",
    3,
    "order_progress",
    "Sua peça está na pintura",
    "Kratos 6 Diorama entrou na etapa que dá vida à peça.",
    "/home-rank/conta/pedidos/o1",
  ),
  notice(
    "n2",
    26,
    "collection_open",
    "A coleção Akatsuki abriu",
    "Você pediu para ser avisado. Veja o calendário e garanta a sua.",
    "/home-rank/colecoes/akatsuki",
  ),
  notice(
    "n3",
    24 * 9,
    "collection_delivery",
    "Asa Noturna está a caminho",
    "Coleção Noites de Gotham, peça 1 de 3.",
    "/home-rank/conta/colecoes",
    true,
  ),
  notice(
    "n4",
    24 * 40,
    "collector_pieces",
    "Seu registro de peças foi respondido",
    "3 peças entraram no seu card.",
    "/home-rank/conta/estante",
    true,
  ),
];
let list: UserNotificationCenterItem[] | null = null;
const current = () => (list ??= build());
export const exampleNotices = () => structuredClone(current());
export function changeExampleNotices(change: "read" | "remove", id?: string) {
  const now = current();
  list =
    change === "remove"
      ? now.filter((item) => item.id !== id)
      : now.map((item) =>
          id === undefined || item.id === id
            ? { ...item, is_read: true }
            : item,
        );
}
