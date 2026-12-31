import { InboxShell } from '@/components/inbox/inbox-shell';

export default function AgentInboxLayout({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  return <InboxShell role="agent">{children}</InboxShell>;
}
