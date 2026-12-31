import { EmptyState } from '@/components/dashboard/empty-state';

export default function OwnerInboxPage(): React.JSX.Element {
  return (
    <div className="flex flex-1 items-center justify-center">
      <EmptyState title="Choisissez une conversation" />
    </div>
  );
}
