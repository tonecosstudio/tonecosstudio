import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isTonecosLocalPreviewEnabled } from "@/services/customer/tonecos-account-service";
import {
  changeExampleNotices,
  exampleNotices,
} from "@/services/notifications/notices-example";
import {
  deleteUserNotification,
  listUserNotifications,
  markAllUserNotificationsAsRead,
  markUserNotificationAsRead,
} from "@/services/notifications/notification-center-service";

const KEY = ["rank-notices"];
const example = () => import.meta.env.DEV && isTonecosLocalPreviewEnabled();

/** Os 50 avisos mais novos da conta. */
export function useNotices(enabled = true) {
  const query = useQuery({
    queryKey: KEY,
    queryFn: async () =>
      example() ? exampleNotices() : listUserNotifications("all"),
    enabled,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
  return {
    ...query,
    unread: query.data?.filter((item) => !item.is_read).length ?? 0,
  };
}

export function useNoticeActions() {
  const queryClient = useQueryClient();
  const change = useMutation({
    mutationFn: async ({
      action,
      id,
    }: {
      action: "read" | "remove";
      id?: string;
    }) => {
      if (example()) return changeExampleNotices(action, id);
      if (action === "remove") await deleteUserNotification(id!);
      else if (id) await markUserNotificationAsRead(id);
      else await markAllUserNotificationsAsRead();
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
  return {
    read: (id?: string) => change.mutate({ action: "read", id }),
    remove: (id: string) => change.mutate({ action: "remove", id }),
    failed: change.isError,
    busy: change.isPending,
  };
}
