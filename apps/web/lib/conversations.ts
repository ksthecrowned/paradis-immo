import { apiFetch } from '@/lib/api';

export type ConversationContext =
  | 'PROPERTY'
  | 'VISIT'
  | 'LEASE'
  | 'BOOKING'
  | 'SALE'
  | 'MAINTENANCE'
  | 'SUPPORT';

export interface Conversation {
  id: string;
  contextType: ConversationContext;
  contextId: string | null;
  propertyId: string | null;
  status: string;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  /** Messages du client que je n'ai pas lus. */
  unreadCount: number;
  property: { id: string; title: string; coverUrl: string | null } | null;
  client: { id: string; name: string | null; avatarUrl: string | null };
}

export interface ConversationDetail extends Conversation {
  otherLastReadAt: string | null;
}

export interface ChatMessage {
  id: string;
  side: 'CLIENT' | 'TEAM' | 'SYSTEM';
  senderName: string | null;
  mine: boolean;
  displayBody: string | null;
  deletedAt: string | null;
  createdAt: string;
}

/** Prévient la liste et le badge qu'une conversation a bougé. */
export const INBOX_CHANGED = 'paradis:inbox-changed';

export function notifyInboxChanged(): void {
  window.dispatchEvent(new Event(INBOX_CHANGED));
}

export async function listManagedConversations(input: {
  page?: number;
  unreadOnly?: boolean;
}): Promise<{ data: Conversation[]; hasMore: boolean }> {
  const params = new URLSearchParams({
    page: String(input.page ?? 1),
    pageSize: '30',
  });
  if (input.unreadOnly) params.set('unread', 'true');
  const res = await apiFetch<{
    data: Conversation[];
    meta: { page: number; totalPages: number };
  }>(`/conversations/managed?${params.toString()}`);
  return { data: res.data, hasMore: res.meta.page < res.meta.totalPages };
}

export async function managedUnreadCount(): Promise<number> {
  return (
    await apiFetch<{ count: number }>('/conversations/managed/unread-count')
  ).count;
}

export async function getConversation(id: string): Promise<ConversationDetail> {
  return apiFetch<ConversationDetail>(`/conversations/${id}`);
}

export async function listMessages(
  id: string,
  before?: string,
): Promise<ChatMessage[]> {
  const params = new URLSearchParams({ limit: '50' });
  if (before) params.set('before', before);
  return (
    await apiFetch<{ data: ChatMessage[] }>(
      `/conversations/${id}/messages?${params.toString()}`,
    )
  ).data;
}

export async function sendMessage(
  id: string,
  body: string,
): Promise<ChatMessage> {
  return apiFetch<ChatMessage>(`/conversations/${id}/messages`, {
    method: 'POST',
    body: { body },
  });
}

export async function markConversationRead(
  id: string,
  messageId: string,
): Promise<void> {
  await apiFetch(`/conversations/${id}/read`, {
    method: 'POST',
    body: { messageId },
  });
}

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

const SUBJECT: Record<ConversationContext, string> = {
  PROPERTY: 'Annonce',
  VISIT: 'Visite',
  LEASE: 'Bail',
  BOOKING: 'Séjour',
  SALE: 'Achat',
  MAINTENANCE: 'Maintenance',
  SUPPORT: 'Aide',
};

export function conversationSubject(conversation: Conversation): string {
  const subject = SUBJECT[conversation.contextType] ?? 'Conversation';
  return conversation.property
    ? `${subject}, ${conversation.property.title}`
    : subject;
}
