import { log } from "@/lib/logger";
import { createRealtimeChannel } from "@/services/supabase/realtime-client";
import type { GroupAttachment, GroupMessage } from "@/types/groups";

type BroadcastGroupMessage = GroupMessage & {
  sender_name: string;
  sender_avatar: string | null;
  attachments: GroupAttachment[];
};

export async function broadcastGroupMessage(
  groupId: string,
  message: BroadcastGroupMessage,
): Promise<void> {
  try {
    const channel = createRealtimeChannel(`group:${groupId}`);

    await channel.send({
      type: "broadcast",
      event: "new_message",
      payload: { message },
    });

    log.debug("Mensagem de grupo enviada via broadcast", {
      groupId,
      messageId: message.id,
    });
  } catch (error) {
    log.error("Erro ao enviar broadcast de mensagem do grupo", {
      error,
      groupId,
      messageId: message.id,
    });
  }
}


