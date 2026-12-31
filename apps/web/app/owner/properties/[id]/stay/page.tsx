import { StaySettingsForm } from '@/components/stays/stay-settings-form';

export default async function OwnerStaySettingsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.JSX.Element> {
  const { id } = await params;
  return <StaySettingsForm role="owner" propertyId={id} />;
}
