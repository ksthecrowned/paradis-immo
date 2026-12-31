import { InspectionEditor } from '@/components/inspections/inspection-editor';

export default async function AgentInspectionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.JSX.Element> {
  const { id } = await params;
  return <InspectionEditor key={id} role="agent" inspectionId={id} />;
}
