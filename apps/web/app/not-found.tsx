import {
  StatusPage,
  statusPrimaryClass,
  statusSecondaryClass,
} from '@/components/status-page';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Page introuvable — Paradis Immo' };

export default function NotFound(): React.JSX.Element {
  return (
    <StatusPage
      title="Cette adresse n’existe pas"
      description="Le lien est peut-être ancien, ou le bien n’est plus en ligne."
    >
      <Link href="/" className={statusPrimaryClass}>
        Aller à l’accueil
      </Link>
      <Link href="/login" className={statusSecondaryClass}>
        Ouvrir mon espace
      </Link>
    </StatusPage>
  );
}
