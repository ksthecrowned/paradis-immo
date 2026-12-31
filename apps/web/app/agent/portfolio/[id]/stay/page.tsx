import { StaySettingsForm } from '@/components/stays/stay-settings-form';

export default async function AgentStaySettingsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.JSX.Element> {
  const { id } = await params;
  return <StaySettingsForm role="agent" propertyId={id} />;
}
