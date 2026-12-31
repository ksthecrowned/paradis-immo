import { ConversationView } from '@/components/inbox/conversation-view';

export default async function OwnerConversationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.JSX.Element> {
  const { id } = await params;
  return <ConversationView key={id} role="owner" conversationId={id} />;
}
