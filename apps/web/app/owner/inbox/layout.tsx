import { InboxShell } from '@/components/inbox/inbox-shell';

export default function OwnerInboxLayout({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  return <InboxShell role="owner">{children}</InboxShell>;
}
