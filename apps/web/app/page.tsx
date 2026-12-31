import type { Metadata } from 'next';
import {
  LandingApp,
  LandingEditorial,
  LandingFooter,
  LandingHero,
  LandingManage,
  LandingNav,
  LandingPaths,
  LandingProperties,
} from '@/components/landing';
import './landing.css';

export const metadata: Metadata = {
  title: 'Paradis Immo — Découvrir, louer, gérer',
  description:
    'Trouvez un bien au Congo. Visites et suivi dans l’application. Gérez votre patrimoine en ligne.',
  icons: {
    icon: '/landing/logo.png',
    apple: '/brand/apple-icon.png',
  },
  openGraph: {
    title: 'Paradis Immo',
    description:
      'Location, vente et gestion immobilière — des biens disponibles, maintenant.',
    locale: 'fr_CG',
    type: 'website',
  },
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'RealEstateAgent',
  name: 'Paradis Immo',
  description: 'Location, vente et gestion immobilière au Congo.',
  areaServed: { '@type': 'Country', name: 'Congo' },
};

export default function HomePage(): React.JSX.Element {
  return (
    <div className="landing min-h-screen antialiased">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <LandingNav />
      <main>
        <LandingHero />
        <LandingProperties />
        <LandingPaths />
        <LandingApp />
        <LandingEditorial />
        <LandingManage />
      </main>
      <LandingFooter />
    </div>
  );
}
