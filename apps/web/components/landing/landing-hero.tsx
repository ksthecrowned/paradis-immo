import Link from 'next/link';
import { ClaustraWall } from './claustra-wall';

/**
 * Hero — accroche et mur de claustra. Les annonces en direct sont dans la
 * section « Biens », juste en dessous (`LandingProperties`).
 */
export function LandingHero(): React.JSX.Element {
  return (
    <section
      id="hero"
      className="lp-dark relative isolate flex min-h-screen flex-col justify-center overflow-hidden bg-(--lp-bg-hero) pt-28 pb-14 md:pb-16"
      aria-labelledby="hero-heading"
    >
      <div className="landing-container relative grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <div className="max-w-xl">
          <h1
            id="hero-heading"
            className="lp-reveal text-[3rem] leading-[0.95] text-balance text-(--lp-on-navy) sm:text-[4rem] xl:text-[5rem]"
          >
            Entrez, c’est chez vous.
          </h1>
          <p className="lp-reveal lp-reveal-delay-1 mt-6 max-w-md text-base leading-relaxed text-(--lp-cool) md:text-xl">
            Location, vente ou courte durée : des biens disponibles, maintenant.
          </p>

          <div className="lp-reveal lp-reveal-delay-2 mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
            <a href="#properties" className="landing-btn landing-btn-primary">
              Voir les biens
            </a>
            <a href="#app" className="landing-btn landing-btn-ghost">
              Télécharger l’app
            </a>
          </div>
          <p className="lp-reveal lp-reveal-delay-2 mt-5 text-sm text-(--lp-cool)">
            Propriétaire ou agent ?{' '}
            <Link
              href="/login"
              className="font-semibold text-(--lp-primary-ink) underline-offset-2 hover:underline"
            >
              Espace gestionnaire
            </Link>
          </p>
        </div>

        <ClaustraWall className="lp-reveal lp-reveal-delay-1 mx-auto h-auto w-full max-w-md lg:max-h-[calc(100svh-11rem)] lg:min-h-120 lg:max-w-none" />
      </div>
    </section>
  );
}
