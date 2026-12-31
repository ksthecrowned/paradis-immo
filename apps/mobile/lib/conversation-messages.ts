import type { ChatMessage } from '@/lib/conversations';

/** Délai laissé par l'API pour supprimer son propre message. */
const DELETE_WINDOW_MS = 5 * 60 * 1000;

export function canDeleteMessage(message: ChatMessage, now = Date.now()): boolean {
  return (
    message.mine &&
    message.deletedAt == null &&
    now - new Date(message.createdAt).getTime() < DELETE_WINDOW_MS
  );
}

/** Ajoute des messages à une liste triée, sans doublon ni perte de l'ordre. */
export function mergeMessages(
  current: ChatMessage[],
  incoming: ChatMessage[],
): ChatMessage[] {
  if (incoming.length === 0) return current;
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  );
}
