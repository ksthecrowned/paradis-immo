'use client';

import { DashboardPageHeader, StatusBadge } from '@/components/dashboard';
import { appDialog } from '@/components/dialogs/app-dialog';
import { FormField, NumberInput } from '@/components/forms';
import { Button } from '@/components/primitives';
import { useRequireSession } from '@/hooks/use-require-session';
import { ApiError } from '@/lib/api';
import { ROUTES } from '@/lib/routes';
import {
  answerOffer,
  counterOffer,
  createAgreementFromOffer,
  financingLabel,
  formatOfferAmount,
  getOfferThread,
  isOpenOffer,
  offerStatus,
  type SaleOffer,
} from '@/lib/sale-offers';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';

const DATE = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
});
const DAY = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' });

function reason(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

function situation(offer: SaleOffer, role: 'owner' | 'agent'): string {
  const until = DAY.format(new Date(offer.validUntil));
  if (isOpenOffer(offer)) {
    if (offer.authorSide === 'SELLER') {
      return `L’acheteur a jusqu’au ${until} pour répondre à votre proposition.`;
    }
    if (offer.ownerDecisionRequired && role === 'agent') {
      return offer.status === 'FORWARDED'
        ? `Le propriétaire a reçu cette offre. Il a jusqu’au ${until} pour répondre.`
        : 'Ce prix demande l’accord du propriétaire. Transmettez-lui l’offre.';
    }
    return `Offre valable jusqu’au ${until}.`;
  }
  switch (offer.status) {
    case 'ACCEPTED':
      return 'Le prix est convenu et le bien est réservé. Reste à préparer le compromis.';
    case 'REJECTED':
      return offer.authorSide === 'SELLER'
        ? 'L’acheteur a refusé votre proposition.'
        : 'Cette offre a été refusée.';
    case 'WITHDRAWN':
      return 'Cette proposition n’est plus en cours.';
    case 'EXPIRED':
      return 'Le délai de réponse est passé.';
    default:
      return '';
  }
}

export function OfferNegotiation({
  role,
  offerId,
}: {
  role: 'owner' | 'agent';
  offerId: string;
}): React.JSX.Element {
  const { ready } = useRequireSession();
  const router = useRouter();
  const [thread, setThread] = useState<SaleOffer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [countering, setCountering] = useState(false);

  const load = useCallback(async () => {
    try {
      setThread(await getOfferThread(offerId));
      setError(null);
    } catch (err) {
      setError(reason(err, 'Impossible de charger cette offre.'));
    }
  }, [offerId]);

  useEffect(() => {
    if (!ready) return;
    void Promise.resolve().then(() => load());
  }, [load, ready]);

  async function run(name: string, task: () => Promise<unknown>): Promise<void> {
    setBusy(name);
    setError(null);
    try {
      await task();
      await load();
    } catch (err) {
      const message = reason(err, 'L’action n’a pas abouti. Réessayez.');
      // L'autre partie a peut-être répondu entre-temps.
      await load();
      setError(message);
    } finally {
      setBusy(null);
    }
  }

  const current = thread?.[thread.length - 1];
  if (!current) {
    return (
      <section className="space-y-6">
        <DashboardPageHeader title="Offre d’achat" />
        {error ? (
          <div role="alert" className="space-y-3 text-danger">
            <p>{error}</p>
            <Button variant="secondary" onClick={() => void load()}>
              Réessayer
            </Button>
          </div>
        ) : (
          <p className="text-muted">Chargement…</p>
        )}
      </section>
    );
  }

  const paths = ROUTES[role];
  const price = formatOfferAmount(current.price);
  const buyer = current.buyerName ?? 'L’acheteur';
  const open = isOpenOffer(current);
  const agentBlocked = current.ownerDecisionRequired && role === 'agent';

  async function accept(): Promise<void> {
    const ok = await appDialog.confirm({
      title: `Accepter ${price} ?`,
      message:
        'Le bien sera réservé pour cet acheteur et les autres offres en cours seront refusées.',
      confirmLabel: 'Accepter l’offre',
    });
    if (ok) await run('accept', () => answerOffer(offerIdOf(), 'accept'));
  }

  async function reject(): Promise<void> {
    const note = await appDialog.prompt({
      title: 'Refuser cette offre ?',
      message: `${buyer} sera prévenu.`,
      label: 'Motif, visible par l’acheteur (facultatif)',
      confirmLabel: 'Refuser',
      variant: 'danger',
      multiline: true,
    });
    if (note === null) return;
    await run('reject', () =>
      answerOffer(offerIdOf(), 'reject', note.trim().slice(0, 300) || undefined),
    );
  }

  function offerIdOf(): string {
    return current!.id;
  }

  return (
    <section className="space-y-6">
      <DashboardPageHeader
        title={current.propertyTitle ?? 'Offre d’achat'}
        description={`Offre de ${buyer}`}
        actions={
          <Link
            href={paths.property(current.propertyId)}
            className="inline-flex h-11 items-center rounded-lg border border-border bg-card px-4 text-sm font-semibold text-active hover:bg-card-hover"
          >
            Voir le bien
          </Link>
        }
      />
      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-danger"
        >
          {error}
        </p>
      ) : null}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="rounded-2xl border border-border bg-table p-5 sm:p-6">
          <StatusBadge {...offerStatus(current)} />
          <p className="mt-3 text-sm text-muted">
            {current.authorSide === 'BUYER'
              ? `${buyer} propose`
              : 'Votre proposition'}
          </p>
          <p className="font-display text-4xl font-bold tracking-[-0.03em] text-active">
            {price}
          </p>
          <p className="mt-2 max-w-prose text-[15px] text-muted">
            {situation(current, role)}
          </p>
          <dl className="mt-5 grid grid-cols-1 gap-4 border-t border-border pt-5 sm:grid-cols-3">
            <Term label="Paiement" value={financingLabel(current.financing)} />
            {current.depositAmount ? (
              <Term
                label="Acompte"
                value={formatOfferAmount(current.depositAmount)}
              />
            ) : null}
            {current.installmentsCount ? (
              <Term
                label="Versements"
                value={String(current.installmentsCount)}
              />
            ) : null}
          </dl>
          {current.conditions ? (
            <div className="mt-4">
              <p className="text-sm text-muted">Conditions</p>
              <p className="mt-1 max-w-prose whitespace-pre-wrap text-[15px] text-active">
                {current.conditions}
              </p>
            </div>
          ) : null}
          {current.decisionNote ? (
            <div className="mt-4">
              <p className="text-sm text-muted">Motif</p>
              <p className="mt-1 max-w-prose whitespace-pre-wrap text-[15px] text-active">
                {current.decisionNote}
              </p>
            </div>
          ) : null}

          {countering ? (
            <CounterForm
              offer={current}
              onCancel={() => setCountering(false)}
              onDone={async () => {
                setCountering(false);
                await load();
              }}
            />
          ) : open ? (
            <div className="mt-6 flex flex-wrap gap-2.5">
              {current.canDecide ? (
                <>
                  {agentBlocked ? (
                    current.status === 'SUBMITTED' ? (
                      <Button
                        loading={busy === 'forward'}
                        disabled={busy !== null}
                        onClick={() =>
                          void run('forward', () =>
                            answerOffer(current.id, 'forward'),
                          )
                        }
                      >
                        Transmettre au propriétaire
                      </Button>
                    ) : null
                  ) : (
                    <Button
                      loading={busy === 'accept'}
                      disabled={busy !== null}
                      onClick={() => void accept()}
                    >
                      Accepter {price}
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    disabled={busy !== null}
                    onClick={() => setCountering(true)}
                  >
                    Proposer un autre prix
                  </Button>
                  <Button
                    variant="ghost"
                    className="text-danger"
                    loading={busy === 'reject'}
                    disabled={busy !== null}
                    onClick={() => void reject()}
                  >
                    Refuser
                  </Button>
                </>
              ) : (
                <Button
                  variant="secondary"
                  loading={busy === 'withdraw'}
                  disabled={busy !== null}
                  onClick={() =>
                    void appDialog
                      .confirm({
                        title: 'Retirer votre proposition ?',
                        message: `${buyer} ne pourra plus l’accepter.`,
                        confirmLabel: 'Retirer',
                        variant: 'danger',
                      })
                      .then((ok) =>
                        ok
                          ? run('withdraw', () =>
                              answerOffer(current.id, 'withdraw'),
                            )
                          : undefined,
                      )
                  }
                >
                  Retirer ma proposition
                </Button>
              )}
            </div>
          ) : current.status === 'ACCEPTED' ? (
            <div className="mt-6 flex flex-wrap gap-2.5">
              <Button
                disabled={busy !== null}
                loading={busy === 'agreement'}
                onClick={() =>
                  void run('agreement', async () => {
                    const { saleAgreementId } = await createAgreementFromOffer(
                      current.id,
                    );
                    router.push(
                      role === 'agent'
                        ? ROUTES.agent.saleAgreement(saleAgreementId)
                        : ROUTES.owner.sale(saleAgreementId),
                    );
                  })
                }
              >
                Préparer le compromis
              </Button>
              <Button
                variant="ghost"
                className="text-danger"
                loading={busy === 'withdraw'}
                disabled={busy !== null}
                onClick={() =>
                  void appDialog
                    .confirm({
                      title: 'Renoncer à cet accord ?',
                      message:
                        'Le bien sera remis en vente. Si un compromis existe, annulez-le d’abord dans son dossier.',
                      confirmLabel: 'Renoncer',
                      variant: 'danger',
                    })
                    .then((ok) =>
                      ok
                        ? run('withdraw', () =>
                            answerOffer(current.id, 'withdraw'),
                          )
                        : undefined,
                    )
                }
              >
                Renoncer
              </Button>
            </div>
          ) : null}
        </div>

        <aside className="rounded-2xl border border-border bg-table p-5">
          <h2 className="text-[17px] font-bold text-active">Négociation</h2>
          <ol className="mt-4 space-y-5">
            {[...thread].reverse().map((offer) => (
              <li key={offer.id} className="flex gap-3">
                <span
                  aria-hidden
                  className={`mt-1.5 size-2.5 shrink-0 rounded-[3px] ${offer.id === current.id ? 'bg-accent' : 'bg-border'}`}
                />
                <div className="min-w-0">
                  <p className="text-sm text-muted">
                    {offer.authorSide === 'BUYER' ? buyer : 'Vendeur'},{' '}
                    {DATE.format(new Date(offer.createdAt))}
                  </p>
                  <p className="font-semibold text-active">
                    {formatOfferAmount(offer.price)}
                  </p>
                  <p className="text-sm text-muted">{offerStatus(offer).label}</p>
                </div>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </section>
  );
}

function Term({
  label,
  value,
}: {
  label: string;
  value: string;
}): React.JSX.Element {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-0.5 text-[15px] font-semibold text-active">{value}</dd>
    </div>
  );
}

function CounterForm({
  offer,
  onCancel,
  onDone,
}: {
  offer: SaleOffer;
  onCancel: () => void;
  onDone: () => Promise<void>;
}): React.JSX.Element {
  const [price, setPrice] = useState(String(Math.round(Number(offer.price))));
  const [conditions, setConditions] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    const amount = Number(price);
    if (!(amount > 0)) {
      setError('Indiquez un prix.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      // Les modalités de l'acheteur sont conservées ; seul le prix change.
      await counterOffer(offer.id, {
        price: amount,
        financing: offer.financing,
        ...(offer.depositAmount && Number(offer.depositAmount) <= amount
          ? { depositAmount: Number(offer.depositAmount) }
          : {}),
        ...(offer.installmentsCount
          ? { installmentsCount: offer.installmentsCount }
          : {}),
        ...(conditions.trim() ? { conditions: conditions.trim() } : {}),
      });
      await onDone();
    } catch (err) {
      setError(reason(err, 'La proposition n’est pas partie. Réessayez.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="mt-6 max-w-lg space-y-4 border-t border-border pt-5"
    >
      <FormField
        name="counter-price"
        label={`Votre prix : ${formatOfferAmount(price || 0)}`}
        error={error}
      >
        <NumberInput
          name="counter-price"
          value={price}
          onChange={setPrice}
          min={0}
          step={100000}
          ariaLabel="Votre prix en francs CFA"
        />
      </FormField>
      <FormField name="counter-conditions" label="Conditions (facultatif)">
        <textarea
          id="counter-conditions"
          value={conditions}
          onChange={(event) => setConditions(event.target.value)}
          maxLength={500}
          rows={3}
          className="block w-full rounded-lg border border-input-border bg-card px-3.5 py-3 text-[15px] text-active placeholder:text-placeholder focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent-ink/25"
        />
      </FormField>
      <div className="flex flex-wrap gap-2.5">
        <Button type="submit" loading={busy}>
          Envoyer la proposition
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          Annuler
        </Button>
      </div>
    </form>
  );
}
