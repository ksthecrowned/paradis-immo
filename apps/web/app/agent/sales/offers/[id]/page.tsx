import { OfferNegotiation } from '@/components/sales/offer-negotiation';

export default async function AgentOfferPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.JSX.Element> {
  const { id } = await params;
  return <OfferNegotiation key={id} role="agent" offerId={id} />;
}
