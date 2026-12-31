import { apiFetch } from '@/lib/api';

export interface PublicMaintenanceTicket {
  id: string;
  propertyId: string;
  reporterId: string;
  assigneeId: string | null;
  title: string;
  description: string;
  priority: string;
  status: string;
  estimatedCost: string | null;
  requiresOwnerApproval: boolean;
  createdAt: string;
  updatedAt: string;
}

export async function listManagedMaintenance(): Promise<
  PublicMaintenanceTicket[]
> {
  return apiFetch<PublicMaintenanceTicket[]>('/maintenance/tickets/managed');
}

export interface PublicMaintenanceTicketDetail extends PublicMaintenanceTicket {
  property: { title: string };
  reporterName: string | null;
  assigneeName: string | null;
  history: Array<{ from: string; to: string; createdAt: string }>;
  comments: Array<{
    id: string;
    authorId: string | null;
    body: string;
    createdAt: string;
  }>;
}

export async function getMaintenanceTicket(
  id: string,
): Promise<PublicMaintenanceTicketDetail> {
  return apiFetch<PublicMaintenanceTicketDetail>(`/maintenance/tickets/${id}`);
}

export interface CreateMaintenanceTicketInput {
  propertyId: string;
  title: string;
  description: string;
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  estimatedCost?: number;
}

export async function createMaintenanceTicket(
  body: CreateMaintenanceTicketInput,
): Promise<PublicMaintenanceTicket> {
  return apiFetch<PublicMaintenanceTicket>('/maintenance/tickets', {
    method: 'POST',
    body,
  });
}

export async function updateMaintenanceTicket(
  id: string,
  body: { estimatedCost?: number },
): Promise<PublicMaintenanceTicket> {
  return apiFetch<PublicMaintenanceTicket>(`/maintenance/tickets/${id}`, {
    method: 'PATCH',
    body,
  });
}

export async function assignMaintenanceTicket(
  id: string,
  assigneeId: string,
): Promise<PublicMaintenanceTicket> {
  return apiFetch<PublicMaintenanceTicket>(
    `/maintenance/tickets/${id}/assign`,
    {
      method: 'PATCH',
      body: { assigneeId },
    },
  );
}

/**
 * Étapes proposées dans l'interface, sous-ensemble des transitions admises par
 * l'API (`ALLOWED_TRANSITIONS`), qui reste seule juge.
 */
const NEXT_STEPS: Record<string, ReadonlyArray<{ to: string; label: string }>> =
  {
    OPEN: [{ to: 'TRIAGED', label: 'Prendre en charge' }],
    REOPENED: [{ to: 'TRIAGED', label: 'Reprendre en charge' }],
    TRIAGED: [
      { to: 'ASSIGNED', label: 'Valider l’intervention' },
      { to: 'AWAITING_QUOTE', label: 'Demander un devis' },
    ],
    AWAITING_QUOTE: [{ to: 'ASSIGNED', label: 'Devis accepté' }],
    ASSIGNED: [{ to: 'IN_PROGRESS', label: 'Démarrer l’intervention' }],
    SCHEDULED: [{ to: 'IN_PROGRESS', label: 'Démarrer l’intervention' }],
    IN_PROGRESS: [{ to: 'RESOLVED', label: 'Marquer comme résolu' }],
    RESOLVED: [
      { to: 'CLOSED', label: 'Clôturer' },
      { to: 'OPEN', label: 'Rouvrir' },
    ],
  };

const CANCELLABLE = new Set([
  'OPEN',
  'TRIAGED',
  'AWAITING_QUOTE',
  'AWAITING_APPROVAL',
  'ASSIGNED',
  'SCHEDULED',
  'IN_PROGRESS',
  'REOPENED',
]);

export function maintenanceNextSteps(
  status: string,
): ReadonlyArray<{ to: string; label: string }> {
  return NEXT_STEPS[status] ?? [];
}

export function canCancelMaintenance(status: string): boolean {
  return CANCELLABLE.has(status);
}

export async function transitionMaintenanceTicket(
  id: string,
  body: { to: string; note?: string; cancelReason?: string },
): Promise<PublicMaintenanceTicket> {
  return apiFetch<PublicMaintenanceTicket>(
    `/maintenance/tickets/${id}/transitions`,
    { method: 'POST', body },
  );
}

export async function addMaintenanceComment(
  id: string,
  body: string,
): Promise<void> {
  await apiFetch(`/maintenance/tickets/${id}/comments`, {
    method: 'POST',
    body: { body },
  });
}

export function maintenanceStatusLabel(status: string): string {
  const map: Record<string, string> = {
    OPEN: 'Ouvert',
    TRIAGED: 'Pris en charge',
    AWAITING_QUOTE: 'Devis attendu',
    AWAITING_APPROVAL: 'Accord attendu',
    ASSIGNED: 'Assigné',
    SCHEDULED: 'Planifié',
    IN_PROGRESS: 'En cours',
    RESOLVED: 'Résolu',
    REOPENED: 'Rouvert',
    DONE: 'Résolu',
    CLOSED: 'Clôturé',
    CANCELLED: 'Annulé',
  };
  return map[status] ?? status;
}

export function maintenanceStatusTone(
  status: string,
): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'DONE' || status === 'RESOLVED' || status === 'CLOSED')
    return 'success';
  if (
    status === 'OPEN' ||
    status === 'REOPENED' ||
    status === 'AWAITING_QUOTE' ||
    status === 'AWAITING_APPROVAL'
  )
    return 'warning';
  return 'neutral';
}

export function maintenancePriorityLabel(priority: string): string {
  const map: Record<string, string> = {
    LOW: 'Basse',
    MEDIUM: 'Moyenne',
    HIGH: 'Haute',
    URGENT: 'Urgente',
  };
  return map[priority] ?? priority;
}
