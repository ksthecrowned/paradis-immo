'use client';

import { DetailCard } from '@/components/detail';
import { appDialog } from '@/components/dialogs/app-dialog';
import { ApiErrorBanner } from '@/components/forms';
import { Button } from '@/components/primitives';
import { listOrganizationAgents, type PublicOrgAgent } from '@/lib/agent/mandates';
import { ApiError } from '@/lib/api';
import { agentOrganizationIds, listMyOrganizations } from '@/lib/me';
import {
  assignMaintenanceTicket,
  canCancelMaintenance,
  maintenanceNextSteps,
  transitionMaintenanceTicket,
  type PublicMaintenanceTicketDetail,
} from '@/lib/owner/maintenance';
import { useEffect, useState } from 'react';

/** Fait avancer un ticket : assignation par nom, étape suivante, annulation. */
export function TicketActions({
  ticket,
  role,
  onChanged,
}: {
  ticket: PublicMaintenanceTicketDetail;
  role: 'owner' | 'agent';
  onChanged: () => Promise<void> | void;
}): React.JSX.Element | null {
  const [agents, setAgents] = useState<PublicOrgAgent[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const steps = maintenanceNextSteps(ticket.status);
  const cancellable = canCancelMaintenance(ticket.status);
  const assignable = role === 'agent' && cancellable;

  useEffect(() => {
    if (!assignable) return;
    let cancelled = false;
    (async () => {
      const agencyId = agentOrganizationIds(await listMyOrganizations())[0];
      const rows = agencyId ? await listOrganizationAgents(agencyId) : [];
      if (!cancelled) setAgents(rows);
    })().catch(() => {
      if (!cancelled) setError('Impossible de charger l’équipe de l’agence.');
    });
    return () => {
      cancelled = true;
    };
  }, [assignable]);

  async function run(key: string, action: () => Promise<unknown>): Promise<void> {
    setBusy(key);
    setError(null);
    try {
      await action();
      await onChanged();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'L’action n’a pas abouti.',
      );
    } finally {
      setBusy(null);
    }
  }

  if (steps.length === 0 && !cancellable) return null;

  return (
    <DetailCard title="Faire avancer">
      <div className="space-y-4 p-5">
        <ApiErrorBanner message={error} className="mb-0" />
        {assignable ? (
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-active">
              Confié à
            </span>
            <select
              value={ticket.assigneeId ?? ''}
              disabled={busy !== null || agents.length === 0}
              onChange={(e) => {
                const id = e.target.value;
                if (id) void run('assign', () => assignMaintenanceTicket(ticket.id, id));
              }}
              className="block w-full rounded-lg border border-input-border bg-card px-3 py-2.5 text-sm text-active disabled:opacity-60"
            >
              <option value="" disabled>
                Choisir un membre de l’équipe
              </option>
              {ticket.assigneeId &&
              !agents.some((a) => a.id === ticket.assigneeId) ? (
                <option value={ticket.assigneeId}>
                  {ticket.assigneeName ?? 'Membre actuel'}
                </option>
              ) : null}
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.name ?? agent.phone ?? 'Sans nom'}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {steps.map((step, index) => (
          <Button
            key={step.to}
            variant={index === 0 ? 'primary' : 'secondary'}
            loading={busy === step.to}
            disabled={busy !== null}
            className="w-full"
            onClick={() =>
              void run(step.to, () =>
                transitionMaintenanceTicket(ticket.id, { to: step.to }),
              )
            }
          >
            {step.label}
          </Button>
        ))}
        {cancellable ? (
          <Button
            variant="ghost"
            disabled={busy !== null}
            className="w-full text-danger"
            onClick={() =>
              void (async () => {
                const ok = await appDialog.confirm({
                  title: 'Annuler ce ticket ?',
                  message:
                    'Le locataire verra que la demande est annulée. Vous ne pourrez pas la rouvrir.',
                  confirmLabel: 'Annuler le ticket',
                  cancelLabel: 'Garder le ticket',
                  variant: 'danger',
                });
                if (ok) {
                  await run('CANCELLED', () =>
                    transitionMaintenanceTicket(ticket.id, { to: 'CANCELLED' }),
                  );
                }
              })()
            }
          >
            Annuler le ticket
          </Button>
        ) : null}
      </div>
    </DetailCard>
  );
}
