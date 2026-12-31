'use client';

import {
  DashboardPageHeader,
  Notice,
  PageState,
  StatusBadge,
} from '@/components/dashboard';
import { appDialog } from '@/components/dialogs/app-dialog';
import { FormField, Input, PhoneInput, Select } from '@/components/forms';
import { Button } from '@/components/primitives';
import { useMyAgency } from '@/hooks/use-my-agency';
import { useRequireSession } from '@/hooks/use-require-session';
import { ApiError, invalidateAccessTokenCache } from '@/lib/api';
import { toE164 } from '@/lib/phone';
import {
  invite,
  leaveOrganization,
  listInvitations,
  listMembers,
  memberRoleLabel,
  removeMember,
  revokeInvitation,
  updateMember,
  type MemberRole,
  type TeamInvitation,
  type TeamMember,
} from '@/lib/team';
import { useSession } from 'next-auth/react';
import { useCallback, useEffect, useState } from 'react';

const DATE = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' });

const message = (err: unknown, fallback: string): string =>
  err instanceof ApiError ? err.message : fallback;

const displayName = (member: TeamMember): string =>
  member.name ?? member.email ?? member.phone ?? 'Membre';

function plural(count: number, word: string): string {
  return `${count} ${word}${count > 1 ? 's' : ''}`;
}

export function TeamPage(): React.JSX.Element {
  const { ready } = useRequireSession();
  const { data: session, update } = useSession();
  const me = session?.user?.id;
  const { agency, isManager, loading, error, reload } = useMyAgency(ready);
  const [members, setMembers] = useState<TeamMember[] | null>(null);
  const [invitations, setInvitations] = useState<TeamInvitation[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    tone: 'success' | 'danger';
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  /** Lien de la dernière invitation : l'API ne le redonne pas ensuite. */
  const [link, setLink] = useState<{ url: string; target: string } | null>(
    null,
  );

  const orgId = agency?.id;
  const load = useCallback(async () => {
    if (!orgId) return;
    try {
      const [people, pending] = await Promise.all([
        listMembers(orgId),
        isManager ? listInvitations(orgId) : Promise.resolve([]),
      ]);
      setMembers(people);
      setInvitations(
        pending.filter((i) => i.status === 'PENDING' || i.status === 'EXPIRED'),
      );
      setLoadError(null);
    } catch (err) {
      setLoadError(message(err, 'Impossible de charger l’équipe.'));
    }
  }, [isManager, orgId]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  async function run(
    key: string,
    action: () => Promise<string>,
    fallback: string,
  ): Promise<boolean> {
    setBusy(key);
    setNotice(null);
    try {
      const text = await action();
      setNotice({ tone: 'success', text });
      await load();
      return true;
    } catch (err) {
      setNotice({ tone: 'danger', text: message(err, fallback) });
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function changeRole(member: TeamMember): Promise<void> {
    const role: MemberRole = member.role === 'ADMIN' ? 'AGENT' : 'ADMIN';
    const ok = await appDialog.confirm({
      title: `Passer ${displayName(member)} en ${memberRoleLabel(role).toLowerCase()} ?`,
      message:
        role === 'ADMIN'
          ? 'Un gérant voit tous les biens et les finances, et gère l’équipe.'
          : 'Un agent ne voit que les biens et les mandats qui lui sont confiés.',
      confirmLabel: 'Changer le rôle',
    });
    if (!ok || !orgId) return;
    await run(
      member.userId,
      async () => {
        await updateMember(orgId, member.userId, { role });
        return `${displayName(member)} est maintenant ${memberRoleLabel(role).toLowerCase()}.`;
      },
      'Le rôle n’a pas changé.',
    );
  }

  async function toggleAccess(member: TeamMember): Promise<void> {
    const disabling = member.status === 'ACTIVE';
    if (disabling) {
      const ok = await appDialog.confirm({
        title: `Suspendre l’accès de ${displayName(member)} ?`,
        message: `Il ne pourra plus ouvrir l’agence.${member.mandates > 0 ? ` ${plural(member.mandates, 'mandat')} à confier à quelqu’un d’autre.` : ''} Vous pourrez rétablir son accès.`,
        confirmLabel: 'Suspendre l’accès',
        variant: 'danger',
      });
      if (!ok) return;
    }
    if (!orgId) return;
    await run(
      member.userId,
      async () => {
        await updateMember(orgId, member.userId, {
          status: disabling ? 'DISABLED' : 'ACTIVE',
        });
        return disabling
          ? `L’accès de ${displayName(member)} est suspendu.`
          : `${displayName(member)} a de nouveau accès à l’agence.`;
      },
      'L’accès n’a pas changé.',
    );
  }

  async function remove(member: TeamMember): Promise<void> {
    const ok = await appDialog.confirm({
      title: `Retirer ${displayName(member)} de l’agence ?`,
      message: `Pour revenir, il lui faudra une nouvelle invitation.${member.mandates > 0 ? ` ${plural(member.mandates, 'mandat')} à confier à quelqu’un d’autre.` : ''}`,
      confirmLabel: 'Retirer',
      variant: 'danger',
    });
    if (!ok || !orgId) return;
    await run(
      member.userId,
      async () => {
        const { mandatesReassigned } = await removeMember(orgId, member.userId);
        return `${displayName(member)} ne fait plus partie de l’agence.${mandatesReassigned > 0 ? ` ${plural(mandatesReassigned, 'mandat')} sans agent.` : ''}`;
      },
      'Ce membre n’a pas été retiré.',
    );
  }

  async function leave(): Promise<void> {
    const ok = await appDialog.confirm({
      title: 'Quitter l’agence ?',
      message:
        'Vous perdrez l’accès à ses biens et à ses dossiers. Vos mandats reviendront au gérant.',
      confirmLabel: 'Quitter l’agence',
      variant: 'danger',
    });
    if (!ok || !orgId) return;
    setBusy('leave');
    try {
      await leaveOrganization(orgId);
      invalidateAccessTokenCache();
      // Un objet est nécessaire : sans lui, la session n'est que relue.
      await update({ refresh: true });
      window.location.assign('/auth/continue');
    } catch (err) {
      setNotice({
        tone: 'danger',
        text: message(err, 'Vous faites toujours partie de l’agence.'),
      });
      setBusy(null);
    }
  }

  async function send(input: {
    email?: string;
    phone?: string;
    role: MemberRole;
  }): Promise<boolean> {
    if (!orgId) return false;
    const target = input.email ?? input.phone ?? '';
    return run(
      'invite',
      async () => {
        const created = await invite(orgId, input);
        setLink(created.inviteUrl ? { url: created.inviteUrl, target } : null);
        return `Invitation envoyée à ${target}.`;
      },
      'L’invitation n’est pas partie.',
    );
  }

  async function renew(row: TeamInvitation): Promise<void> {
    if (!orgId) return;
    const target = row.email ?? row.phone ?? '';
    await run(
      row.id,
      async () => {
        await revokeInvitation(orgId, row.id);
        const created = await invite(orgId, {
          ...(row.email ? { email: row.email } : { phone: row.phone ?? '' }),
          role: row.role,
        });
        setLink(created.inviteUrl ? { url: created.inviteUrl, target } : null);
        return `Nouveau lien envoyé à ${target}. L’ancien ne marche plus.`;
      },
      'Le nouveau lien n’est pas parti.',
    );
  }

  async function revoke(row: TeamInvitation): Promise<void> {
    if (!orgId) return;
    const target = row.email ?? row.phone ?? '';
    const done = await run(
      row.id,
      async () => {
        await revokeInvitation(orgId, row.id);
        return `L’invitation de ${target} est annulée.`;
      },
      'L’invitation est toujours valable.',
    );
    if (done && link?.target === target) setLink(null);
  }

  return (
    <section className="space-y-6">
      <DashboardPageHeader
        title="Équipe"
        description={agency?.name}
        actions={
          agency && !loading ? (
            <Button
              variant="secondary"
              loading={busy === 'leave'}
              onClick={() => void leave()}
            >
              Quitter l’agence
            </Button>
          ) : undefined
        }
      />

      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      {link ? <InviteLink {...link} onClose={() => setLink(null)} /> : null}

      {error || loadError ? (
        <PageState
          error={error ?? loadError}
          onRetry={error ? reload : () => void load()}
        />
      ) : !loading && !agency ? (
        <p className="text-muted">Vous ne faites partie d’aucune agence.</p>
      ) : !members ? (
        <PageState />
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="space-y-5">
            <ul className="divide-y divide-border rounded-2xl border border-border bg-table">
              {members.map((member) => (
                <li
                  key={member.userId}
                  className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5"
                >
                  <div className="min-w-48 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-active">
                        {displayName(member)}
                        {member.userId === me ? ' (vous)' : ''}
                      </span>
                      <StatusBadge
                        label={memberRoleLabel(member.role)}
                        tone={member.role === 'AGENT' ? 'neutral' : 'accent'}
                      />
                      {member.status === 'DISABLED' ? (
                        <StatusBadge label="Accès suspendu" tone="danger" />
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm text-muted">
                      {[
                        member.email ?? member.phone,
                        member.mandates > 0
                          ? plural(member.mandates, 'mandat')
                          : 'Aucun mandat confié',
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  </div>
                  {isManager &&
                  member.userId !== me &&
                  member.role !== 'OWNER' ? (
                    <div className="flex flex-wrap gap-2">
                      {member.status === 'ACTIVE' ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busy !== null}
                          onClick={() => void changeRole(member)}
                        >
                          {member.role === 'ADMIN'
                            ? 'Passer agent'
                            : 'Passer gérant'}
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy !== null}
                        onClick={() => void toggleAccess(member)}
                      >
                        {member.status === 'ACTIVE'
                          ? 'Suspendre'
                          : 'Rétablir l’accès'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-danger"
                        disabled={busy !== null}
                        onClick={() => void remove(member)}
                      >
                        Retirer
                      </Button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>

            {invitations.length > 0 ? (
              <div className="rounded-2xl border border-border bg-table">
                <h2 className="border-b border-border px-4 py-3 text-[17px] font-bold text-active sm:px-5">
                  Invitations en attente
                </h2>
                <ul className="divide-y divide-border">
                  {invitations.map((row) => (
                    <li
                      key={row.id}
                      className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5"
                    >
                      <div className="min-w-48 flex-1">
                        <p className="font-semibold text-active">
                          {row.email ?? row.phone}
                        </p>
                        <p className="mt-1 text-sm text-muted">
                          {memberRoleLabel(row.role)}.{' '}
                          {row.status === 'EXPIRED'
                            ? 'Le lien a expiré.'
                            : `Valable jusqu’au ${DATE.format(new Date(row.expiresAt))}.`}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busy !== null}
                          onClick={() => void renew(row)}
                        >
                          Envoyer un nouveau lien
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-danger"
                          disabled={busy !== null}
                          onClick={() => void revoke(row)}
                        >
                          Annuler
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>

          {isManager ? (
            <InviteForm busy={busy === 'invite'} onSend={send} />
          ) : (
            <p className="rounded-2xl border border-border bg-card p-5 text-sm text-muted">
              Seul un gérant peut inviter ou retirer un membre.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function InviteForm({
  busy,
  onSend,
}: {
  busy: boolean;
  onSend: (input: {
    email?: string;
    phone?: string;
    role: MemberRole;
  }) => Promise<boolean>;
}): React.JSX.Element {
  const [channel, setChannel] = useState<'email' | 'phone'>('email');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<MemberRole>('AGENT');
  const [problem, setProblem] = useState<string | null>(null);

  async function submit(): Promise<void> {
    setProblem(null);
    const e164 = channel === 'phone' ? toE164(phone, 'CG') : null;
    if (channel === 'phone' && !e164) {
      setProblem('Ce numéro n’est pas valable.');
      return;
    }
    const sent = await onSend({
      ...(channel === 'email' ? { email: email.trim() } : { phone: e164! }),
      role,
    });
    if (sent) {
      setEmail('');
      setPhone('');
    }
  }

  return (
    <form
      className="space-y-4 rounded-2xl border border-border bg-card p-5"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <h2 className="text-[17px] font-bold text-active">Inviter quelqu’un</h2>
      <FormField name="invite-channel" label="Envoyer le lien par">
        <Select
          id="invite-channel"
          value={channel}
          onChange={(event) =>
            setChannel(event.target.value === 'phone' ? 'phone' : 'email')
          }
        >
          <option value="email">E-mail</option>
          <option value="phone">WhatsApp</option>
        </Select>
      </FormField>
      {channel === 'email' ? (
        <FormField name="invite-email" label="Adresse e-mail" required>
          <Input
            id="invite-email"
            type="email"
            required
            maxLength={200}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </FormField>
      ) : (
        <PhoneInput
          name="invite-phone"
          required
          value={phone}
          onChange={setPhone}
          error={problem}
        />
      )}
      <FormField name="invite-role" label="Rôle">
        <Select
          id="invite-role"
          value={role}
          onChange={(event) =>
            setRole(event.target.value === 'ADMIN' ? 'ADMIN' : 'AGENT')
          }
        >
          <option value="AGENT">Agent</option>
          <option value="ADMIN">Gérant</option>
        </Select>
      </FormField>
      <p className="text-sm text-muted">
        {role === 'ADMIN'
          ? 'Un gérant voit tous les biens et les finances, et gère l’équipe.'
          : 'Un agent ne voit que les biens et les mandats que vous lui confiez.'}
      </p>
      {problem ? (
        <p role="alert" className="text-sm text-danger">
          {problem}
        </p>
      ) : null}
      <Button type="submit" className="w-full" loading={busy}>
        Envoyer l’invitation
      </Button>
      <p className="text-sm text-muted">
        Le lien sert une seule fois et dure 7 jours.
      </p>
    </form>
  );
}

function InviteLink({
  url,
  target,
  onClose,
}: {
  url: string;
  target: string;
  onClose: () => void;
}): React.JSX.Element {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
      <p className="text-sm text-muted">
        Si {target} n’a rien reçu, transmettez ce lien vous-même. Il ne sera
        plus affiché ensuite.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          readOnly
          value={url}
          aria-label="Lien d’invitation"
          className="min-w-56 flex-1"
          onFocus={(event) => event.target.select()}
        />
        <Button
          variant="secondary"
          onClick={() =>
            void navigator.clipboard
              .writeText(url)
              .then(() => setCopied(true))
              .catch(() => setCopied(false))
          }
        >
          {copied ? 'Lien copié' : 'Copier le lien'}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Fermer
        </Button>
      </div>
    </div>
  );
}
