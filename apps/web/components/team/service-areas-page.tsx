'use client';

import { DashboardPageHeader, Notice, PageState } from '@/components/dashboard';
import { FormField, Select } from '@/components/forms';
import { Button } from '@/components/primitives';
import { useMyAgency } from '@/hooks/use-my-agency';
import { useRequireSession } from '@/hooks/use-require-session';
import { ApiError } from '@/lib/api';
import {
  listArrondissements,
  listCities,
  listQuartiers,
  type PublicArrondissement,
  type PublicCity,
  type PublicQuartier,
} from '@/lib/owner/locations';
import { getServiceAreas, saveServiceAreas } from '@/lib/team';
import { useCallback, useEffect, useMemo, useState } from 'react';

type Group = PublicArrondissement & { quartiers: PublicQuartier[] };

export function ServiceAreasPage(): React.JSX.Element {
  const { ready } = useRequireSession();
  const { agency, isManager, loading, error, reload } = useMyAgency(ready);
  /** Quartier → nom, pour toutes les villes. */
  const [selected, setSelected] = useState<Map<string, string> | null>(null);
  const [saved, setSaved] = useState<string>('');
  const [cities, setCities] = useState<PublicCity[]>([]);
  const [cityId, setCityId] = useState('');
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    tone: 'success' | 'danger';
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const orgId = agency?.id;
  const key = (ids: Iterable<string>): string => [...ids].sort().join();

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoadError(null);
    try {
      const [areas, all] = await Promise.all([
        getServiceAreas(orgId),
        listCities(),
      ]);
      setSelected(new Map(areas.quartiers.map((q) => [q.id, q.name])));
      setSaved(key(areas.quartiers.map((q) => q.id)));
      setCities(all);
      setCityId((current) => current || (all[0]?.id ?? ''));
    } catch (err) {
      setLoadError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger vos zones.',
      );
    }
  }, [orgId]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  useEffect(() => {
    if (!cityId) return;
    let active = true;
    void (async () => {
      setGroups(null);
      try {
        const rows = await listArrondissements(cityId);
        const full = await Promise.all(
          rows.map(async (row) => ({
            ...row,
            quartiers: await listQuartiers(row.id),
          })),
        );
        if (active) setGroups(full.filter((g) => g.quartiers.length > 0));
      } catch {
        if (active) setLoadError('Impossible de charger les quartiers.');
      }
    })();
    return () => {
      active = false;
    };
  }, [cityId]);

  const dirty = selected !== null && key(selected.keys()) !== saved;
  const names = useMemo(
    () => [...(selected?.values() ?? [])].sort((a, b) => a.localeCompare(b)),
    [selected],
  );

  function toggle(quartiers: PublicQuartier[], on: boolean): void {
    setNotice(null);
    setSelected((current) => {
      const next = new Map(current ?? []);
      for (const q of quartiers) {
        if (on) next.set(q.id, q.name);
        else next.delete(q.id);
      }
      return next;
    });
  }

  async function save(): Promise<void> {
    if (!orgId || !selected) return;
    setBusy(true);
    try {
      const result = await saveServiceAreas(orgId, [...selected.keys()]);
      setSaved(key(result.quartierIds));
      setNotice({ tone: 'success', text: 'Vos zones sont enregistrées.' });
    } catch (err) {
      setNotice({
        tone: 'danger',
        text:
          err instanceof ApiError
            ? err.message
            : 'Vos zones n’ont pas été enregistrées.',
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-6">
      <DashboardPageHeader
        title="Zones couvertes"
        description="Les quartiers où votre agence prend des mandats."
      />
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      {error || loadError ? (
        <PageState
          error={error ?? loadError}
          onRetry={error ? reload : () => void load()}
        />
      ) : !loading && !agency ? (
        <p className="text-muted">Vous ne faites partie d’aucune agence.</p>
      ) : !selected ? (
        <PageState />
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="space-y-5">
            <FormField name="city" label="Ville" className="max-w-sm">
              <Select
                id="city"
                value={cityId}
                onChange={(event) => setCityId(event.target.value)}
              >
                {cities.map((city) => (
                  <option key={city.id} value={city.id}>
                    {city.name}
                  </option>
                ))}
              </Select>
            </FormField>
            {groups === null ? (
              <PageState />
            ) : groups.length === 0 ? (
              <p className="text-muted">
                Aucun quartier n’est encore enregistré pour cette ville.
              </p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {groups.map((group) => {
                  const all = group.quartiers.every((q) => selected.has(q.id));
                  return (
                    <fieldset
                      key={group.id}
                      disabled={!isManager}
                      className="rounded-2xl border border-border bg-table p-5"
                    >
                      <legend className="sr-only">{group.name}</legend>
                      <div className="flex items-center justify-between gap-3">
                        <h2 className="text-[17px] font-bold text-active">
                          {group.name}
                        </h2>
                        {isManager ? (
                          <button
                            type="button"
                            onClick={() => toggle(group.quartiers, !all)}
                            className="text-sm font-semibold text-accent-ink hover:underline"
                          >
                            {all ? 'Tout retirer' : 'Tout choisir'}
                          </button>
                        ) : null}
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2">
                        {group.quartiers.map((q) => {
                          const on = selected.has(q.id);
                          return (
                            <label
                              key={q.id}
                              className={`inline-flex min-h-10 cursor-pointer items-center rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-within:ring-2 focus-within:ring-accent-ink ${on ? 'border-transparent bg-action text-on-action' : 'border-border bg-card text-active hover:bg-card-hover'}`}
                            >
                              <input
                                type="checkbox"
                                className="sr-only"
                                checked={on}
                                onChange={() => toggle([q], !on)}
                              />
                              {q.name}
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                  );
                })}
              </div>
            )}
          </div>
          <div className="space-y-4 rounded-2xl border border-border bg-card p-5 xl:sticky xl:top-24">
            <h2 className="text-[17px] font-bold text-active">
              {names.length === 0
                ? 'Aucun quartier choisi'
                : `${names.length} quartier${names.length > 1 ? 's' : ''}`}
            </h2>
            <p className="text-sm text-muted">
              {names.length > 0
                ? names.join(', ')
                : 'Choisissez les quartiers où vous travaillez.'}
            </p>
            {isManager ? (
              <Button
                className="w-full"
                loading={busy}
                disabled={!dirty}
                onClick={() => void save()}
              >
                Enregistrer
              </Button>
            ) : (
              <p className="text-sm text-muted">
                Seul un gérant peut modifier les zones.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
