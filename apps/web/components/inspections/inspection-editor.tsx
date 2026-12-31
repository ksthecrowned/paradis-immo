'use client';

import { DashIcon } from '@/components/dash-icon';
import { DashboardPageHeader, StatusBadge } from '@/components/dashboard';
import { appDialog } from '@/components/dialogs/app-dialog';
import { FormField, Input, Textarea } from '@/components/forms';
import { Button } from '@/components/primitives';
import { useRequireSession } from '@/hooks/use-require-session';
import { ApiError } from '@/lib/api';
import {
  CONDITIONS,
  conditionLabel,
  getInspection,
  inspectionStatus,
  inspectionTitle,
  saveInspection,
  signInspection,
  uploadInspectionPhoto,
  type Inspection,
  type InspectionInput,
  type ItemCondition,
} from '@/lib/inspections';
import { ROUTES } from '@/lib/routes';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

type DraftItem = {
  id: string;
  label: string;
  condition: ItemCondition;
  comment: string;
  photos: Array<{ key: string; url: string | null }>;
};
type DraftRoom = { id: string; name: string; items: DraftItem[] };
type Draft = {
  rooms: DraftRoom[];
  water: string;
  electricity: string;
  keys: Array<{ id: string; label: string; count: string }>;
  comment: string;
};

/** Points à vérifier par défaut, pour ne pas partir d'une page blanche. */
const SUGGESTED: Record<string, string[]> = {
  Salon: ['Murs', 'Sol', 'Plafond', 'Fenêtres', 'Prises et interrupteurs'],
  Chambre: ['Murs', 'Sol', 'Plafond', 'Fenêtres', 'Porte'],
  Cuisine: ['Murs', 'Sol', 'Évier et robinet', 'Placards', 'Prises'],
  'Salle de bain': ['Murs', 'Sol', 'Douche', 'Lavabo', 'WC'],
  Extérieur: ['Portail', 'Clôture', 'Cour', 'Compteurs'],
};
const DATE = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

let sequence = 0;
function uid(): string {
  sequence += 1;
  return `nouveau-${sequence}`;
}

function toDraft(inspection: Inspection): Draft {
  return {
    rooms: inspection.rooms.map((room) => ({
      id: room.id,
      name: room.name,
      items: room.items.map((item) => ({
        id: item.id,
        label: item.label,
        condition: item.condition,
        comment: item.comment ?? '',
        photos: item.photoKeys.map((key, index) => ({
          key,
          url: item.photoUrls[index] ?? null,
        })),
      })),
    })),
    water: inspection.meters?.water ?? '',
    electricity: inspection.meters?.electricity ?? '',
    keys: (inspection.keys ?? []).map((key) => ({
      id: uid(),
      label: key.label,
      count: String(key.count),
    })),
    comment: inspection.generalComment ?? '',
  };
}

function toInput(draft: Draft): InspectionInput {
  return {
    generalComment: draft.comment.trim(),
    meters: {
      water: draft.water.trim(),
      electricity: draft.electricity.trim(),
    },
    keys: draft.keys
      .filter((key) => key.label.trim())
      .map((key) => ({
        label: key.label.trim(),
        count: Math.min(50, Math.max(0, Math.round(Number(key.count) || 0))),
      })),
    rooms: draft.rooms.map((room) => ({
      name: room.name.trim() || 'Pièce',
      items: room.items
        .filter((item) => item.label.trim())
        .map((item) => ({
          label: item.label.trim(),
          condition: item.condition,
          ...(item.comment.trim() ? { comment: item.comment.trim() } : {}),
          photoKeys: item.photos.map((photo) => photo.key),
        })),
    })),
  };
}

function reason(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

export function InspectionEditor({
  role,
  inspectionId,
}: {
  role: 'owner' | 'agent';
  inspectionId: string;
}): React.JSX.Element {
  const { ready } = useRequireSession();
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const show = useCallback((next: Inspection) => {
    setInspection(next);
    setDraft(toDraft(next));
    setDirty(false);
  }, []);

  const load = useCallback(async () => {
    try {
      show(await getInspection(inspectionId));
      setError(null);
    } catch (err) {
      setError(reason(err, 'Impossible de charger l’état des lieux.'));
    }
  }, [inspectionId, show]);

  useEffect(() => {
    if (!ready) return;
    void Promise.resolve().then(load);
  }, [load, ready]);

  // Fermer l'onglet en pleine visite ferait perdre la saisie.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent): void => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  function change(update: (current: Draft) => Draft): void {
    setDraft((current) => (current ? update(current) : current));
    setDirty(true);
    setSaved(false);
  }

  function changeRoom(id: string, update: (room: DraftRoom) => DraftRoom): void {
    change((d) => ({
      ...d,
      rooms: d.rooms.map((room) => (room.id === id ? update(room) : room)),
    }));
  }

  function changeItem(
    roomId: string,
    itemId: string,
    patch: Partial<DraftItem> | ((item: DraftItem) => Partial<DraftItem>),
  ): void {
    changeRoom(roomId, (room) => ({
      ...room,
      items: room.items.map((item) =>
        item.id === itemId
          ? { ...item, ...(typeof patch === 'function' ? patch(item) : patch) }
          : item,
      ),
    }));
  }

  function addRoom(name: string): void {
    const labels =
      SUGGESTED[Object.keys(SUGGESTED).find((k) => name.startsWith(k)) ?? ''] ??
      ['Murs', 'Sol', 'Plafond'];
    change((d) => ({
      ...d,
      rooms: [
        ...d.rooms,
        {
          id: uid(),
          name,
          items: labels.map((label) => ({
            id: uid(),
            label,
            condition: 'GOOD',
            comment: '',
            photos: [],
          })),
        },
      ],
    }));
  }

  async function save(): Promise<Inspection | null> {
    if (!draft) return null;
    setBusy('save');
    setError(null);
    try {
      const next = await saveInspection(inspectionId, toInput(draft));
      show(next);
      setSaved(true);
      return next;
    } catch (err) {
      setError(reason(err, 'L’enregistrement a échoué. Votre saisie est gardée.'));
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function sign(): Promise<void> {
    const ok = await appDialog.confirm({
      title: 'Signer cet état des lieux ?',
      message:
        'Le locataire sera prévenu pour le relire et le signer. Si vous le corrigez ensuite, vous devrez le signer à nouveau.',
      confirmLabel: 'Signer',
    });
    if (!ok) return;
    if (dirty && !(await save())) return;
    setBusy('sign');
    setError(null);
    try {
      show(await signInspection(inspectionId));
    } catch (err) {
      setError(reason(err, 'La signature a échoué. Réessayez.'));
    } finally {
      setBusy(null);
    }
  }

  async function addPhotos(
    roomId: string,
    itemId: string,
    files: FileList,
  ): Promise<void> {
    setBusy(`photo-${itemId}`);
    setError(null);
    try {
      for (const file of Array.from(files)) {
        const photo = await uploadInspectionPhoto(inspectionId, file);
        changeItem(roomId, itemId, (item) => ({
          photos: [...item.photos, photo].slice(0, 20),
        }));
      }
    } catch (err) {
      setError(reason(err, 'La photo n’a pas pu être envoyée.'));
    } finally {
      setBusy(null);
    }
  }

  if (!inspection || !draft) {
    return (
      <section className="space-y-6">
        <DashboardPageHeader title="État des lieux" />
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

  const locked = inspection.tenantSignedAt !== null;
  const itemCount = draft.rooms.reduce((sum, r) => sum + r.items.length, 0);

  return (
    <section className="space-y-6">
      <DashboardPageHeader
        title={inspectionTitle(inspection.type)}
        breadcrumb={[
          { label: 'Paradis Immo', href: ROUTES[role].dashboard },
          { label: 'Baux', href: ROUTES[role].leases },
          { label: 'Bail', href: ROUTES[role].lease(inspection.leaseId) },
          { label: 'État des lieux' },
        ]}
        description={`Fait le ${DATE.format(new Date(inspection.performedAt))}`}
        actions={
          <Link
            href={ROUTES[role].lease(inspection.leaseId)}
            className="inline-flex h-11 items-center rounded-lg border border-border bg-card px-4 text-sm font-semibold text-active hover:bg-card-hover"
          >
            Voir le bail
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge {...inspectionStatus(inspection)} />
        <p className="text-sm text-muted">
          {locked
            ? `Signé par les deux parties le ${DATE.format(new Date(inspection.tenantSignedAt!))}. Il ne peut plus être modifié.`
            : inspection.managerSignedAt
              ? 'Vous avez signé. Toute correction retire votre signature.'
              : 'Relevez chaque pièce avec le locataire, puis signez.'}
        </p>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-danger"
        >
          {error}
        </p>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-5">
          {draft.rooms.map((room) => (
            <div
              key={room.id}
              className="rounded-2xl border border-border bg-table"
            >
              <div className="flex items-center gap-3 border-b border-border px-4 py-3 sm:px-5">
                {locked ? (
                  <h2 className="flex-1 text-[17px] font-bold text-active">
                    {room.name}
                  </h2>
                ) : (
                  <>
                    <input
                      value={room.name}
                      onChange={(event) =>
                        changeRoom(room.id, (r) => ({
                          ...r,
                          name: event.target.value,
                        }))
                      }
                      maxLength={120}
                      aria-label="Nom de la pièce"
                      className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1.5 text-[17px] font-bold text-active hover:border-border focus:border-accent-ink focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        void appDialog
                          .confirm({
                            title: `Retirer « ${room.name} » ?`,
                            message: 'Ses éléments et ses photos seront retirés.',
                            confirmLabel: 'Retirer',
                            variant: 'danger',
                          })
                          .then((ok) =>
                            ok
                              ? change((d) => ({
                                  ...d,
                                  rooms: d.rooms.filter((r) => r.id !== room.id),
                                }))
                              : undefined,
                          )
                      }
                      className="rounded-lg px-3 py-2 text-sm font-semibold text-danger hover:bg-danger/10"
                    >
                      Retirer
                    </button>
                  </>
                )}
              </div>
              <ul className="divide-y divide-border">
                {room.items.map((item) => (
                  <li key={item.id} className="space-y-3 px-4 py-4 sm:px-5">
                    {locked ? (
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="font-semibold text-active">{item.label}</p>
                        <p className="text-sm text-muted">
                          {conditionLabel(item.condition)}
                        </p>
                        {item.comment ? (
                          <p className="w-full text-sm text-muted">
                            {item.comment}
                          </p>
                        ) : null}
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center gap-3">
                          <Input
                            value={item.label}
                            onChange={(event) =>
                              changeItem(room.id, item.id, {
                                label: event.target.value,
                              })
                            }
                            maxLength={200}
                            placeholder="Élément"
                            aria-label="Élément"
                            className="min-w-40 flex-1"
                          />
                          <div
                            role="radiogroup"
                            aria-label={`État : ${item.label}`}
                            className="flex flex-wrap gap-1"
                          >
                            {CONDITIONS.map((option) => {
                              const active = item.condition === option.value;
                              return (
                                <button
                                  key={option.value}
                                  type="button"
                                  role="radio"
                                  aria-checked={active}
                                  onClick={() =>
                                    changeItem(room.id, item.id, {
                                      condition: option.value,
                                    })
                                  }
                                  className={`h-10 rounded-lg px-3 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink ${
                                    active
                                      ? option.value === 'DAMAGED' ||
                                        option.value === 'MISSING'
                                        ? 'bg-danger/15 text-danger'
                                        : 'bg-action text-on-action'
                                      : 'text-muted hover:bg-card-hover hover:text-active'
                                  }`}
                                >
                                  {option.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                          <Input
                            value={item.comment}
                            onChange={(event) =>
                              changeItem(room.id, item.id, {
                                comment: event.target.value,
                              })
                            }
                            maxLength={1000}
                            placeholder="Remarque (facultatif)"
                            aria-label={`Remarque sur ${item.label}`}
                            className="min-w-40 flex-1"
                          />
                          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold text-active focus-within:ring-2 focus-within:ring-accent-ink hover:bg-card-hover">
                            <DashIcon
                              icon="solar:camera-linear"
                              width={18}
                              height={18}
                            />
                            {busy === `photo-${item.id}` ? 'Envoi…' : 'Photo'}
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,image/heic"
                              multiple
                              disabled={busy !== null}
                              className="sr-only"
                              onChange={(event) => {
                                if (event.target.files?.length) {
                                  void addPhotos(
                                    room.id,
                                    item.id,
                                    event.target.files,
                                  );
                                }
                                event.target.value = '';
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            aria-label={`Retirer ${item.label || 'cet élément'}`}
                            onClick={() =>
                              changeRoom(room.id, (r) => ({
                                ...r,
                                items: r.items.filter((i) => i.id !== item.id),
                              }))
                            }
                            className="inline-flex size-10 items-center justify-center rounded-lg text-muted hover:bg-danger/10 hover:text-danger"
                          >
                            <DashIcon
                              icon="solar:trash-bin-minimalistic-linear"
                              width={19}
                              height={19}
                            />
                          </button>
                        </div>
                      </>
                    )}
                    {item.photos.length > 0 ? (
                      <ul className="flex flex-wrap gap-2">
                        {item.photos.map((photo, index) => (
                          <li key={photo.key} className="relative">
                            {photo.url ? (
                              <a
                                href={photo.url}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`Agrandir la photo ${index + 1} de ${item.label}`}
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire */}
                                <img
                                  src={photo.url}
                                  alt=""
                                  className="size-20 rounded-lg object-cover"
                                />
                              </a>
                            ) : (
                              <span className="flex size-20 items-center justify-center rounded-lg bg-card-hover text-center text-xs text-muted">
                                Photo indisponible
                              </span>
                            )}
                            {locked ? null : (
                              <button
                                type="button"
                                aria-label={`Retirer la photo ${index + 1}`}
                                onClick={() =>
                                  changeItem(room.id, item.id, {
                                    photos: item.photos.filter(
                                      (p) => p.key !== photo.key,
                                    ),
                                  })
                                }
                                className="absolute -right-2 -top-2 inline-flex size-7 items-center justify-center rounded-full border border-border bg-card text-active shadow-sm"
                              >
                                ×
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ul>
              {locked ? null : (
                <button
                  type="button"
                  onClick={() =>
                    changeRoom(room.id, (r) => ({
                      ...r,
                      items: [
                        ...r.items,
                        {
                          id: uid(),
                          label: '',
                          condition: 'GOOD',
                          comment: '',
                          photos: [],
                        },
                      ],
                    }))
                  }
                  className="w-full border-t border-border px-5 py-3.5 text-left text-sm font-semibold text-accent-ink hover:bg-card-hover/50"
                >
                  Ajouter un élément
                </button>
              )}
            </div>
          ))}

          {locked ? null : (
            <div className="rounded-2xl border border-dashed border-border p-5">
              <h2 className="text-[17px] font-bold text-active">
                Ajouter une pièce
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {Object.keys(SUGGESTED).map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => {
                      const same = draft.rooms.filter((r) =>
                        r.name.startsWith(name),
                      ).length;
                      addRoom(same > 0 ? `${name} ${same + 1}` : name);
                    }}
                    className="h-10 rounded-lg border border-border bg-card px-4 text-sm font-semibold text-active hover:bg-card-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink"
                  >
                    {name}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => addRoom('Autre pièce')}
                  className="h-10 rounded-lg px-4 text-sm font-semibold text-accent-ink hover:underline"
                >
                  Autre
                </button>
              </div>
            </div>
          )}
        </div>

        <aside className="space-y-5 xl:sticky xl:top-24">
          <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
            <h2 className="text-[17px] font-bold text-active">
              Compteurs et clés
            </h2>
            {locked ? (
              <dl className="space-y-2 text-sm">
                <Line label="Eau" value={draft.water || 'Non relevé'} />
                <Line
                  label="Électricité"
                  value={draft.electricity || 'Non relevé'}
                />
                {draft.keys.map((key) => (
                  <Line key={key.id} label={key.label} value={key.count} />
                ))}
              </dl>
            ) : (
              <>
                <FormField name="water" label="Compteur d’eau">
                  <Input
                    id="water"
                    value={draft.water}
                    maxLength={40}
                    onChange={(event) =>
                      change((d) => ({ ...d, water: event.target.value }))
                    }
                  />
                </FormField>
                <FormField name="electricity" label="Compteur d’électricité">
                  <Input
                    id="electricity"
                    value={draft.electricity}
                    maxLength={40}
                    onChange={(event) =>
                      change((d) => ({ ...d, electricity: event.target.value }))
                    }
                  />
                </FormField>
                {draft.keys.map((key) => (
                  <div key={key.id} className="flex gap-2">
                    <Input
                      value={key.label}
                      maxLength={80}
                      placeholder="Clé"
                      aria-label="Nom de la clé"
                      className="min-w-0 flex-1"
                      onChange={(event) =>
                        change((d) => ({
                          ...d,
                          keys: d.keys.map((k) =>
                            k.id === key.id
                              ? { ...k, label: event.target.value }
                              : k,
                          ),
                        }))
                      }
                    />
                    <Input
                      value={key.count}
                      inputMode="numeric"
                      aria-label={`Nombre de ${key.label || 'clés'}`}
                      className="w-16"
                      onChange={(event) =>
                        change((d) => ({
                          ...d,
                          keys: d.keys.map((k) =>
                            k.id === key.id
                              ? {
                                  ...k,
                                  count: event.target.value.replace(/\D/g, ''),
                                }
                              : k,
                          ),
                        }))
                      }
                    />
                  </div>
                ))}
                <button
                  type="button"
                  className="text-sm font-semibold text-accent-ink hover:underline"
                  onClick={() =>
                    change((d) => ({
                      ...d,
                      keys: [
                        ...d.keys,
                        {
                          id: uid(),
                          label:
                            d.keys.length === 0 ? 'Porte d’entrée' : '',
                          count: '1',
                        },
                      ],
                    }))
                  }
                >
                  Ajouter une clé
                </button>
              </>
            )}
          </div>

          <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
            {locked ? (
              draft.comment ? (
                <>
                  <h2 className="text-[17px] font-bold text-active">Remarque</h2>
                  <p className="whitespace-pre-wrap text-sm text-active">
                    {draft.comment}
                  </p>
                </>
              ) : (
                <p className="text-sm text-muted">Aucune remarque générale.</p>
              )
            ) : (
              <>
                <FormField name="comment" label="Remarque générale">
                  <Textarea
                    id="comment"
                    value={draft.comment}
                    maxLength={2000}
                    rows={3}
                    onChange={(event) =>
                      change((d) => ({ ...d, comment: event.target.value }))
                    }
                  />
                </FormField>
                <div className="flex flex-col gap-2.5">
                  <Button
                    variant="secondary"
                    loading={busy === 'save'}
                    disabled={!dirty || busy !== null}
                    onClick={() => void save()}
                  >
                    Enregistrer
                  </Button>
                  {!inspection.managerSignedAt || dirty ? (
                    <Button
                      loading={busy === 'sign'}
                      disabled={itemCount === 0 || busy !== null}
                      onClick={() => void sign()}
                    >
                      Signer et envoyer au locataire
                    </Button>
                  ) : null}
                </div>
                <p role="status" className="text-sm text-muted">
                  {saved && !dirty
                    ? 'Enregistré.'
                    : dirty
                      ? 'Modifications non enregistrées.'
                      : itemCount === 0
                        ? 'Ajoutez au moins une pièce pour signer.'
                        : ''}
                </p>
              </>
            )}
          </div>

          {inspection.reserves.length > 0 ? (
            <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
              <h2 className="text-[17px] font-bold text-active">Réserves</h2>
              <ul className="space-y-3">
                {inspection.reserves.map((reserve) => (
                  <li key={reserve.id}>
                    <p className="whitespace-pre-wrap text-sm text-active">
                      {reserve.text}
                    </p>
                    <p className="text-[13px] text-muted">
                      {DATE.format(new Date(reserve.createdAt))}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </aside>
      </div>
    </section>
  );
}

function Line({
  label,
  value,
}: {
  label: string;
  value: string;
}): React.JSX.Element {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="font-semibold text-active">{value}</dd>
    </div>
  );
}
