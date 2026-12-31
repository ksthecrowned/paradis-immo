'use client';

import { DashboardPageHeader } from '@/components/dashboard';
import { FormField, Input, Select, Textarea } from '@/components/forms';
import { Button } from '@/components/primitives';
import { useRequireSession } from '@/hooks/use-require-session';
import { ApiError } from '@/lib/api';
import { getProperty, type PublicProperty } from '@/lib/owner/properties';
import { ROUTES } from '@/lib/routes';
import {
  createSeasonalRate,
  deleteSeasonalRate,
  getStaySettings,
  listSeasonalRates,
  saveStaySettings,
  type SeasonalRate,
  type StaySettings,
} from '@/lib/stay-settings';
import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';

type Form = Record<
  | 'rate'
  | 'weekend'
  | 'weekly'
  | 'monthly'
  | 'cleaning'
  | 'baseGuests'
  | 'maxGuests'
  | 'extraGuest'
  | 'minNights'
  | 'maxNights'
  | 'notice'
  | 'booking'
  | 'policy'
  | 'depositMode'
  | 'deposit'
  | 'checkIn'
  | 'checkOut'
  | 'rules'
  | 'arrival',
  string
>;

const POLICIES: Record<string, string> = {
  FLEXIBLE:
    'Remboursé en entier jusqu’à 24 h avant l’arrivée. Ensuite, la première nuit est gardée.',
  MODERATE:
    'Remboursé en entier jusqu’à 5 jours avant l’arrivée. Ensuite, la moitié.',
  STRICT:
    'La moitié est remboursée jusqu’à 7 jours avant l’arrivée. Ensuite, rien.',
};
const DAY = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const whole = (value: string | null | undefined): string =>
  value == null ? '' : String(Math.round(Number(value)));
const grouped = (value: string): string =>
  value.replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const digits = (value: string): number => Number(value.replace(/\D/g, ''));
const percent = (value: string | null | undefined): string =>
  value == null ? '' : String(Math.round(Number(value) * 100));

function toForm(s: StaySettings | null, property: PublicProperty): Form {
  return {
    rate: grouped(whole(s?.baseNightlyRate ?? String(property.price))),
    weekend: grouped(whole(s?.weekendNightlyRate)),
    weekly: percent(s?.weeklyDiscount),
    monthly: percent(s?.monthlyDiscount),
    cleaning: grouped(whole(s?.cleaningFee ?? '0')),
    baseGuests: String(s?.baseGuests ?? 2),
    maxGuests: String(s?.maxGuests ?? 4),
    extraGuest: grouped(whole(s?.extraGuestFee ?? '0')),
    minNights: String(s?.minNights ?? 1),
    maxNights: String(s?.maxNights ?? 90),
    notice: String(s?.advanceNoticeHours ?? 24),
    booking: s?.instantBook === false ? 'REQUEST' : 'INSTANT',
    policy: s?.cancellationPolicy ?? 'MODERATE',
    depositMode: s?.depositMode ?? 'NONE',
    deposit: grouped(whole(s?.depositAmount ?? '0')),
    checkIn: s?.checkInFrom ?? '14:00',
    checkOut: s?.checkOutBefore ?? '11:00',
    rules: s?.houseRules ?? '',
    arrival: s?.arrivalInstructions ?? '',
  };
}

function reason(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

export function StaySettingsForm({
  role,
  propertyId,
}: {
  role: 'owner' | 'agent';
  propertyId: string;
}): React.JSX.Element {
  const { ready } = useRequireSession();
  const [property, setProperty] = useState<PublicProperty | null>(null);
  const [settings, setSettings] = useState<StaySettings | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [rates, setRates] = useState<SeasonalRate[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle');

  const load = useCallback(async () => {
    try {
      const [p, s, r] = await Promise.all([
        getProperty(propertyId),
        getStaySettings(propertyId),
        listSeasonalRates(propertyId),
      ]);
      setProperty(p);
      setSettings(s);
      setForm(toForm(s, p));
      setRates(r);
      setError(null);
    } catch (err) {
      setError(reason(err, 'Impossible de charger les réglages.'));
    }
  }, [propertyId]);

  useEffect(() => {
    if (!ready) return;
    void Promise.resolve().then(load);
  }, [load, ready]);

  if (!form || !property) {
    return (
      <section className="space-y-6">
        <DashboardPageHeader title="Réglages du séjour" />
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

  const set = (key: keyof Form, value: string): void => {
    setForm((current) => (current ? { ...current, [key]: value } : current));
    setStatus('idle');
  };

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!form) return;
    if (digits(form.rate) <= 0) {
      setError('Indiquez le prix d’une nuit.');
      return;
    }
    setStatus('saving');
    setError(null);
    const discount = (value: string): number | null =>
      digits(value) > 0 ? Math.min(99, digits(value)) / 100 : null;
    try {
      const next = await saveStaySettings(propertyId, {
        baseNightlyRate: digits(form.rate),
        weekendNightlyRate: digits(form.weekend) || null,
        weeklyDiscount: discount(form.weekly),
        monthlyDiscount: discount(form.monthly),
        cleaningFee: digits(form.cleaning),
        baseGuests: digits(form.baseGuests) || 1,
        maxGuests: digits(form.maxGuests) || 1,
        extraGuestFee: digits(form.extraGuest),
        minNights: digits(form.minNights) || 1,
        maxNights: digits(form.maxNights) || 1,
        advanceNoticeHours: digits(form.notice),
        instantBook: form.booking === 'INSTANT',
        cancellationPolicy: form.policy,
        depositMode: form.depositMode,
        depositAmount: form.depositMode === 'NONE' ? 0 : digits(form.deposit),
        checkInFrom: form.checkIn,
        checkOutBefore: form.checkOut,
        houseRules: form.rules.trim(),
        arrivalInstructions: form.arrival.trim(),
      });
      setSettings(next);
      setForm(toForm(next, property!));
      setStatus('saved');
    } catch (err) {
      setError(reason(err, 'L’enregistrement a échoué. Réessayez.'));
      setStatus('idle');
    }
  }

  const money = (key: keyof Form, label: string, hint?: string): ReactNode => (
    <Field name={key} label={label} hint={hint}>
      <Input
        id={key}
        value={form[key]}
        inputMode="numeric"
        onChange={(event) => set(key, grouped(event.target.value))}
      />
    </Field>
  );
  const count = (key: keyof Form, label: string, hint?: string): ReactNode => (
    <Field name={key} label={label} hint={hint}>
      <Input
        id={key}
        value={form[key]}
        inputMode="numeric"
        onChange={(event) =>
          set(key, event.target.value.replace(/\D/g, '').slice(0, 4))
        }
      />
    </Field>
  );

  return (
    <section className="space-y-6">
      <DashboardPageHeader
        title="Réglages du séjour"
        description={property.title}
        actions={
          <Link
            href={ROUTES[role].property(propertyId)}
            className="inline-flex h-11 items-center rounded-lg border border-border bg-card px-4 text-sm font-semibold text-active hover:bg-card-hover"
          >
            Voir le bien
          </Link>
        }
      />
      {property.mode !== 'RENT_SHORT' ? (
        <p className="text-muted">
          Ces réglages ne concernent que les biens proposés en séjour.
        </p>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
          <form onSubmit={(event) => void submit(event)} className="space-y-5">
            <Block title="Prix, en FCFA">
              {money('rate', 'Une nuit')}
              {money('weekend', 'Une nuit de week-end', 'Vide : même prix')}
              {money('cleaning', 'Ménage, par séjour')}
              {money('extraGuest', 'Voyageur en plus, par nuit')}
              {count('weekly', 'Remise dès 7 nuits (%)')}
              {count('monthly', 'Remise dès 28 nuits (%)')}
            </Block>
            <Block title="Accueil">
              <Field name="checkIn" label="Arrivée à partir de">
                <Input
                  id="checkIn"
                  type="time"
                  required
                  value={form.checkIn}
                  onChange={(event) => set('checkIn', event.target.value)}
                />
              </Field>
              <Field name="checkOut" label="Départ avant">
                <Input
                  id="checkOut"
                  type="time"
                  required
                  value={form.checkOut}
                  onChange={(event) => set('checkOut', event.target.value)}
                />
              </Field>
              <div className="sm:col-span-2">
                <Field
                  name="arrival"
                  label="Comment entrer dans le logement"
                  hint="Visible par le voyageur 48 h avant l’arrivée, une fois le séjour confirmé."
                >
                  <Textarea
                    id="arrival"
                    rows={4}
                    maxLength={4000}
                    value={form.arrival}
                    placeholder="Où trouver les clés, qui appeler, repères pour le taxi…"
                    onChange={(event) => set('arrival', event.target.value)}
                  />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Field name="rules" label="Règles de la maison">
                  <Textarea
                    id="rules"
                    rows={3}
                    maxLength={4000}
                    value={form.rules}
                    onChange={(event) => set('rules', event.target.value)}
                  />
                </Field>
              </div>
            </Block>
            <Block title="Réservation">
              {count('baseGuests', 'Voyageurs inclus dans le prix')}
              {count('maxGuests', 'Voyageurs au maximum')}
              {count('minNights', 'Nuits au minimum')}
              {count('maxNights', 'Nuits au maximum')}
              {count('notice', 'Délai avant l’arrivée (heures)')}
              <Field name="booking" label="Confirmation">
                <Select
                  id="booking"
                  value={form.booking}
                  onChange={(event) => set('booking', event.target.value)}
                >
                  <option value="INSTANT">Immédiate après paiement</option>
                  <option value="REQUEST">J’accepte chaque demande</option>
                </Select>
              </Field>
              <Field name="depositMode" label="Caution">
                <Select
                  id="depositMode"
                  value={form.depositMode}
                  onChange={(event) => set('depositMode', event.target.value)}
                >
                  <option value="NONE">Pas de caution</option>
                  <option value="COLLECT_ON_BOOKING">À la réservation</option>
                  <option value="ON_SITE">Sur place</option>
                </Select>
              </Field>
              {form.depositMode === 'NONE'
                ? null
                : money('deposit', 'Montant de la caution')}
              <div className="sm:col-span-2">
                <Field
                  name="policy"
                  label="Annulation"
                  hint={POLICIES[form.policy]}
                >
                  <Select
                    id="policy"
                    value={form.policy}
                    onChange={(event) => set('policy', event.target.value)}
                  >
                    <option value="FLEXIBLE">Souple</option>
                    <option value="MODERATE">Modérée</option>
                    <option value="STRICT">Stricte</option>
                  </Select>
                </Field>
              </div>
            </Block>
            {error ? (
              <p role="alert" className="text-danger">
                {error}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center gap-4">
              <Button type="submit" loading={status === 'saving'}>
                Enregistrer les réglages
              </Button>
              <p role="status" className="text-sm text-muted">
                {status === 'saved'
                  ? 'Réglages enregistrés.'
                  : settings === null
                    ? 'Pas encore enregistrés : vérifiez le prix, puis enregistrez.'
                    : ''}
              </p>
            </div>
          </form>
          <SeasonalRates
            propertyId={propertyId}
            rates={rates}
            onChanged={async () => setRates(await listSeasonalRates(propertyId))}
          />
        </div>
      )}
    </section>
  );
}

/** Le conseil est écrit sous le champ : une info-bulle ne se voit pas. */
function Field({
  name,
  label,
  hint,
  children,
}: {
  name: string;
  label: string;
  hint?: string;
  children: ReactNode;
}): React.JSX.Element {
  return (
    <div>
      <FormField name={name} label={label}>
        {children}
      </FormField>
      {hint ? <p className="mt-1.5 text-[13px] text-muted">{hint}</p> : null}
    </div>
  );
}

function Block({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}): React.JSX.Element {
  return (
    <fieldset className="rounded-2xl border border-border bg-card p-5">
      <legend className="sr-only">{title}</legend>
      <h2 aria-hidden className="mb-4 text-[17px] font-bold text-active">
        {title}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

function SeasonalRates({
  propertyId,
  rates,
  onChanged,
}: {
  propertyId: string;
  rates: SeasonalRate[];
  onChanged: () => Promise<void>;
}): React.JSX.Element {
  const [label, setLabel] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [rate, setRate] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(name: string, task: () => Promise<unknown>): Promise<void> {
    setBusy(name);
    setError(null);
    try {
      await task();
      await onChanged();
    } catch (err) {
      setError(reason(err, 'L’action n’a pas abouti. Réessayez.'));
    } finally {
      setBusy(null);
    }
  }

  return (
    <aside className="space-y-4 rounded-2xl border border-border bg-card p-5">
      <div>
        <h2 className="text-[17px] font-bold text-active">
          Prix selon la période
        </h2>
        <p className="mt-1 text-sm text-muted">
          Ils remplacent le prix d’une nuit entre ces dates.
        </p>
      </div>
      {rates.length > 0 ? (
        <ul className="divide-y divide-border">
          {rates.map((row) => (
            <li key={row.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-active">
                  {row.label || 'Période'}
                </p>
                <p className="text-sm text-muted">
                  {DAY.format(new Date(row.startDate))} au{' '}
                  {DAY.format(new Date(row.endDate))}
                </p>
              </div>
              <p className="whitespace-nowrap text-sm font-semibold text-active">
                {grouped(whole(row.nightlyRate))} FCFA
              </p>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Retirer ${row.label || 'cette période'}`}
                loading={busy === row.id}
                disabled={busy !== null}
                onClick={() =>
                  void run(row.id, () => deleteSeasonalRate(propertyId, row.id))
                }
              >
                Retirer
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <form
        className="space-y-3 border-t border-border pt-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!start || !end || digits(rate) <= 0) {
            setError('Indiquez les deux dates et le prix.');
            return;
          }
          void run('add', async () => {
            await createSeasonalRate(propertyId, {
              startDate: start,
              endDate: end,
              nightlyRate: digits(rate),
              ...(label.trim() ? { label: label.trim() } : {}),
            });
            setLabel('');
            setStart('');
            setEnd('');
            setRate('');
          });
        }}
      >
        <Field name="season-label" label="Nom">
          <Input
            id="season-label"
            value={label}
            maxLength={120}
            placeholder="Fêtes de fin d’année"
            onChange={(event) => setLabel(event.target.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field name="season-start" label="Du">
            <Input
              id="season-start"
              type="date"
              value={start}
              onChange={(event) => setStart(event.target.value)}
            />
          </Field>
          <Field name="season-end" label="Au">
            <Input
              id="season-end"
              type="date"
              value={end}
              min={start || undefined}
              onChange={(event) => setEnd(event.target.value)}
            />
          </Field>
        </div>
        <Field name="season-rate" label="Prix d’une nuit, en FCFA">
          <Input
            id="season-rate"
            value={rate}
            inputMode="numeric"
            onChange={(event) => setRate(grouped(event.target.value))}
          />
        </Field>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        <Button type="submit" variant="secondary" loading={busy === 'add'}>
          Ajouter la période
        </Button>
      </form>
    </aside>
  );
}
