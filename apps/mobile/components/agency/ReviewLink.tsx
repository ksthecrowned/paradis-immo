import { Button } from '@/components/ui/Button';
import type { ReviewSource } from '@/lib/tenancy';
import { router } from 'expo-router';

/** Rien ne s'affiche si le bien n'est rattaché à aucune agence. */
export function ReviewLink({
  property,
  source,
  sourceId,
}: {
  property: { agencyId: string; agencyName?: string };
  source: ReviewSource;
  sourceId: string;
}): React.JSX.Element | null {
  if (!property.agencyId || property.agencyId === 'unknown-org') return null;
  return (
    <Button
      label="Donner mon avis sur l’agence"
      variant="outline"
      onPress={() =>
        router.push({
          pathname: '/review',
          params: {
            agencyId: property.agencyId,
            agencyName: property.agencyName ?? '',
            source,
            sourceId,
          },
        })
      }
    />
  );
}
