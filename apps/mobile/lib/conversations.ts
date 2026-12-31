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
  unreadCount: number;
  property: { id: string; title: string; coverUrl: string | null } | null;
  counterpart: { organizationName: string | null; assignedName: string | null };
}

export interface ConversationDetail extends Conversation {
  otherLastReadAt: string | null;
}

export interface ChatMessage {
  id: string;
  side: 'CLIENT' | 'TEAM' | 'SYSTEM';
  senderName: string | null;
  mine: boolean;
  body: string | null;
  displayBody: string | null;
  deletedAt: string | null;
  createdAt: string;
}

export async function openConversation(
  contextType: ConversationContext,
  contextId: string,
): Promise<Conversation> {
  return apiFetch<Conversation>('/conversations', {
    method: 'POST',
    body: { contextType, contextId },
  });
}

export async function listConversations(
  page = 1,
): Promise<{ data: Conversation[]; hasMore: boolean }> {
  const res = await apiFetch<{
    data: Conversation[];
    meta: { page: number; totalPages: number };
  }>(`/conversations?page=${page}&pageSize=20`);
  return { data: res.data, hasMore: res.meta.page < res.meta.totalPages };
}

export async function getConversation(id: string): Promise<ConversationDetail> {
  return apiFetch<ConversationDetail>(`/conversations/${id}`);
}

export async function listMessages(
  id: string,
  cursor: { before?: string; after?: string } = {},
): Promise<ChatMessage[]> {
  const params = new URLSearchParams({ limit: '50' });
  if (cursor.before) params.set('before', cursor.before);
  if (cursor.after) params.set('after', cursor.after);
  const res = await apiFetch<{ data: ChatMessage[] }>(
    `/conversations/${id}/messages?${params.toString()}`,
  );
  return res.data;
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

export async function deleteMessage(messageId: string): Promise<void> {
  await apiFetch(`/messages/${messageId}`, { method: 'DELETE' });
}

export async function getUnreadMessages(): Promise<number> {
  return (await apiFetch<{ count: number }>('/conversations/unread-count'))
    .count;
}

export function conversationTitle(conversation: Conversation): string {
  return (
    conversation.counterpart.organizationName ??
    conversation.counterpart.assignedName ??
    'Paradis Immo'
  );
}

const SUBJECT: Record<ConversationContext, string> = {
  PROPERTY: 'Annonce',
  VISIT: 'Visite',
  LEASE: 'Votre bail',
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
