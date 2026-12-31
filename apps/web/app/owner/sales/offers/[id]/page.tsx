import { OfferNegotiation } from '@/components/sales/offer-negotiation';

export default async function OwnerOfferPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.JSX.Element> {
  const { id } = await params;
  return <OfferNegotiation key={id} role="owner" offerId={id} />;
}
