import Link from 'next/link';
import { LandingLogo } from './landing-logo';
import { LandingStoreBadges } from './landing-store-badges';

export function LandingFooter(): React.JSX.Element {
  return (
    <footer className="lp-dark bg-[#083227] text-(--lp-on-navy)">
      <div className="landing-container grid gap-12 py-16 md:grid-cols-[1.2fr_0.8fr_0.9fr] md:gap-10 md:py-20">
        <div>
          <LandingLogo textClassName="!text-(--lp-on-navy)" />
          <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-(--lp-cool)">
            Immobilier au Congo — location, vente et gestion, du premier clic à
            la clé.
          </p>
          <div className="mt-8">
            <p className="mb-3 text-[12px] font-semibold tracking-[0.12em] uppercase text-(--lp-primary-ink)">
              Application
            </p>
            <LandingStoreBadges size="md" />
          </div>
        </div>

        <nav aria-label="Explorer">
          <p className="text-[12px] font-semibold tracking-[0.12em] uppercase text-(--lp-primary-ink)">
            Explorer
          </p>
          <ul className="mt-4 space-y-3 text-[15px]">
            <li>
              <Link
                href="/#properties"
                className="text-(--lp-cool) transition-colors hover:text-(--lp-on-navy)"
              >
                Biens
              </Link>
            </li>
            <li>
              <Link
                href="/#paths"
                className="text-(--lp-cool) transition-colors hover:text-(--lp-on-navy)"
              >
                La plateforme
              </Link>
            </li>
            <li>
              <Link
                href="/#app"
                className="text-(--lp-cool) transition-colors hover:text-(--lp-on-navy)"
              >
                Application
              </Link>
            </li>
            <li>
              <Link
                href="/#manage"
                className="text-(--lp-cool) transition-colors hover:text-(--lp-on-navy)"
              >
                Gestion
              </Link>
            </li>
          </ul>
        </nav>

        <nav aria-label="Espace professionnel">
          <p className="text-[12px] font-semibold tracking-[0.12em] uppercase text-(--lp-primary-ink)">
            Professionnels
          </p>
          <ul className="mt-4 space-y-3 text-[15px]">
            <li>
              <Link
                href="/login"
                className="text-(--lp-cool) transition-colors hover:text-(--lp-on-navy)"
              >
                Espace gestionnaire
              </Link>
            </li>
            <li>
              <Link
                href="/register"
                className="text-(--lp-cool) transition-colors hover:text-(--lp-on-navy)"
              >
                Créer mon espace
              </Link>
            </li>
            <li>
              <Link
                href="/privacy"
                className="text-(--lp-cool) transition-colors hover:text-(--lp-on-navy)"
              >
                Confidentialité
              </Link>
            </li>
            <li>
              <Link
                href="/account/delete"
                className="text-(--lp-cool) transition-colors hover:text-(--lp-on-navy)"
              >
                Supprimer mon compte
              </Link>
            </li>
          </ul>
        </nav>
      </div>

      <div className="border-t border-white/10">
        <div className="landing-container flex flex-col gap-2 py-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-(--lp-cool)">
            ©{new Date().getFullYear()} Paradis Immo
          </p>
          <p className="text-sm text-(--lp-cool)">Congo</p>
        </div>
      </div>
    </footer>
  );
}
