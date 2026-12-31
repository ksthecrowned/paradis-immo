import { apiFetch } from '@/lib/api';
import { DASH_ICONS } from '@/lib/dash-icons';
import { ROUTES } from '@/lib/routes';
import type { DashboardRole } from '@/components/dashboard/sidebar-nav';

export type PublicNotification = {
  id: string;
  userId: string;
  channel: string;
  type: string;
  payload: Record<string, unknown>;
  status: string;
  sentAt: string | null;
  readAt: string | null;
  createdAt: string;
};

export type NotificationKind = 'visit' | 'payment' | 'maintenance' | 'mandate' | 'info';

export type NotificationView = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  time: string;
  createdAt: string;
  read: boolean;
  href: string | null;
  icon: string;
};

function stringField(
  payload: Record<string, unknown>,
  key: string,
  fallback = '',
): string {
  const value = payload[key];
  return typeof value === 'string' ? value : fallback;
}

/** Titre et phrase de chaque type émis par l'API. `{org}` : nom de l'organisation. */
const TEXTS: Record<string, readonly [title: string, body: string]> = {
  VISIT_HOLD: [
    'Créneau réservé',
    'Terminez votre paiement dans les 15 minutes pour garder ce créneau.',
  ],
  VISIT_REMINDER_J1: ['Visite demain', 'Votre visite a lieu demain.'],
  VISIT_REMINDER_H2: ['Visite dans 2 heures', 'Votre visite commence bientôt.'],
  VISIT_AGENT_REMINDER_J1: ['Visite demain', 'Vous accompagnez une visite demain.'],
  VISIT_AGENT_REMINDER_H2: ['Visite dans 2 heures', 'Vous accompagnez une visite bientôt.'],
  VISIT_CONFIRMED: ['Visite confirmée', 'Votre visite est confirmée.'],
  VISIT_REMINDER: ['Rappel de visite', 'Votre visite approche.'],
  VISIT_CHANGED: [
    'Visite modifiée',
    'Une visite a été annulée ou reprogrammée.',
  ],
  VISIT_CANCELLED: ['Visite annulée', 'La visite prévue n’aura pas lieu.'],
  VISIT_COMPLETED: [
    'Visite terminée',
    'La visite est marquée comme effectuée.',
  ],
  VISIT_NO_SHOW: ['Visite manquée', 'La visite est marquée comme non honorée.'],
  VISIT_UNCONFIRMED: ['Visite à confirmer', 'Indiquez si la visite a eu lieu.'],
  VISIT_AGENT_ASSIGNED: [
    'Agent désigné',
    'Un agent est désigné pour la visite.',
  ],
  VISIT_AGENT_CONFIRMED: ['Agent confirmé', 'L’agent a confirmé sa présence.'],
  VISIT_AGENT_UNCONFIRMED: [
    'Agent à confirmer',
    'La présence de l’agent n’est pas encore confirmée.',
  ],
  STAY_HOLD: [
    'Séjour en attente de paiement',
    'Les dates sont bloquées 15 minutes, le temps de payer.',
  ],
  PAYMENT_INITIATED: [
    'Paiement à finaliser',
    'Validez le paiement sur votre téléphone.',
  ],
  PAYMENT_RECEIPT_READY: ['Paiement reçu', 'Votre reçu est disponible.'],
  PAYMENT_RECEIVED: ['Paiement reçu', 'Un paiement vient d’être enregistré.'],
  PAYMENT_FAILED: [
    'Paiement échoué',
    'Le paiement n’a pas abouti. Vous pouvez réessayer.',
  ],
  REFUND_DONE: [
    'Remboursement effectué',
    'Votre remboursement est enregistré.',
  ],
  DISPUTE_RESOLVED: [
    'Réponse à votre contestation',
    'Votre contestation de paiement a reçu une réponse.',
  ],
  INSPECTION_TO_SIGN: [
    'État des lieux à signer',
    'Un état des lieux attend votre signature.',
  ],
  INSPECTION_SIGNED: [
    'État des lieux signé',
    'Le locataire a signé l’état des lieux.',
  ],
  INSPECTION_RESERVE_ADDED: [
    'Réserve ajoutée',
    'Le locataire a ajouté une réserve à l’état des lieux.',
  ],
  DISPUTE_OPENED: [
    'Litige ouvert',
    'Une contestation de paiement est à examiner.',
  ],
  RENT_DUE_SOON: ['Loyer à venir', 'Votre prochaine échéance approche.'],
  RENT_OVERDUE: ['Loyer en retard', 'Une échéance n’est pas réglée.'],
  RENT_REMINDER_MANUAL: [
    'Rappel de loyer',
    'Votre gestionnaire vous rappelle une échéance.',
  ],
  RENT_INDEXATION_PROPOSED: [
    'Révision du loyer',
    'Une révision annuelle du loyer est proposée.',
  ],
  LATE_FEE_APPLIED: [
    'Pénalité de retard',
    'Une pénalité a été ajoutée à votre échéance.',
  ],
  LATE_FEE_WAIVED: [
    'Pénalité annulée',
    'Votre gestionnaire a annulé la pénalité de retard.',
  ],
  FORMAL_NOTICE_SENT: [
    'Mise en demeure',
    'Une mise en demeure est disponible dans votre bail.',
  ],
  LEASE_INVITATION: ['Bail à consulter', 'Un bail vous est proposé.'],
  LEASE_TENANT_SIGNED: [
    'Bail signé par le locataire',
    'La signature du bailleur est attendue.',
  ],
  LEASE_LANDLORD_SIGNED: [
    'Bail signé par le bailleur',
    'La signature du locataire est attendue.',
  ],
  LEASE_STARTED: ['Bail actif', 'Le bail est signé et actif.'],
  LEASE_RENEWED: ['Bail renouvelé', 'Le bail est prolongé.'],
  LEASE_RENEWAL_PROPOSED: [
    'Renouvellement proposé',
    'Un renouvellement de bail est à examiner.',
  ],
  LEASE_TERMINATION_NOTICE: [
    'Congé déposé',
    'Un départ est annoncé sur un de vos baux.',
  ],
  LEASE_NOTICE_WITHDRAWN: ['Congé annulé', 'Le bail continue comme avant.'],
  CO_TENANT_ADDED: ['Colocataire ajouté', 'Un colocataire rejoint le bail.'],
  AMENDMENT_PROPOSED: [
    'Avenant à signer',
    'Un avenant au bail attend votre signature.',
  ],
  AMENDMENT_APPLIED: ['Avenant appliqué', 'L’avenant au bail est en vigueur.'],
  DEPOSIT_DEDUCTION_PROPOSED: [
    'Retenue sur caution',
    'Une retenue sur la caution est proposée.',
  ],
  DEPOSIT_DEDUCTION_CONTESTED: [
    'Retenue contestée',
    'Une retenue sur la caution est contestée.',
  ],
  DEPOSIT_REFUND_DUE: [
    'Caution à restituer',
    'La restitution de la caution arrive à échéance.',
  ],
  DEPOSIT_SETTLED: ['Caution soldée', 'Le solde de la caution est arrêté.'],
  APPLICATION_SUBMITTED: [
    'Nouvelle candidature',
    'Une candidature est à examiner.',
  ],
  APPLICATION_ACCEPTED: [
    'Candidature acceptée',
    'Votre candidature est retenue.',
  ],
  APPLICATION_REJECTED: [
    'Candidature refusée',
    'Votre candidature n’a pas été retenue.',
  ],
  APPLICATION_WITHDRAWN: [
    'Candidature retirée',
    'Le candidat a retiré son dossier.',
  ],
  MAINTENANCE_OPENED: ['Demande de maintenance', 'La demande est enregistrée.'],
  MAINTENANCE_NEW: [
    'Nouveau ticket',
    'Un ticket de maintenance est à traiter.',
  ],
  MAINTENANCE_UPDATE: [
    'Maintenance mise à jour',
    'Le ticket a changé d’étape.',
  ],
  MANDATE_PROPOSED: [
    'Mandat proposé',
    'Une proposition de mandat attend votre réponse.',
  ],
  MANDATE_ACCEPTED: ['Mandat accepté', 'Le mandat de gestion est actif.'],
  MANDATE_DECLINED: ['Mandat refusé', 'La proposition de mandat est refusée.'],
  MANDATE_TERMINATED: ['Mandat résilié', 'Le mandat de gestion a pris fin.'],
  MANDATE_EXPIRING: ['Mandat bientôt échu', 'Pensez à renouveler le mandat.'],
  MANDATE_ASSIGNED: ['Mandat confié', 'Un mandat vient de vous être confié.'],
  MANDATE_ACTION_PENDING: [
    'Mandat à traiter',
    'Une action est attendue sur un mandat.',
  ],
  APPROVAL_PENDING: [
    'Accord demandé',
    'Une décision est attendue de votre part.',
  ],
  APPROVAL_REQUESTED: [
    'Accord demandé',
    'Une décision est attendue de votre part.',
  ],
  APPROVAL_DECIDED: [
    'Décision rendue',
    'Une demande d’accord a reçu une réponse.',
  ],
  SALE_INQUIRY_CREATED: [
    'Nouvelle demande d’achat',
    'Un acheteur s’intéresse à un bien.',
  ],
  SALE_OFFER_RECEIVED: ['Offre reçue', 'Une offre d’achat est à examiner.'],
  SALE_OFFER_FORWARDED: [
    'Offre transmise',
    'Une offre a été transmise au vendeur.',
  ],
  SALE_OFFER_DECIDED: [
    'Réponse à l’offre',
    'Une offre d’achat a reçu une réponse.',
  ],
  BUYER_PAYMENT_PROOF_REQUESTED: [
    'Demande de preuves',
    '{org} demande l’accès à vos preuves de paiement.',
  ],
  SOLVENCY_CHECK_REQUESTED: [
    'Demande de solvabilité',
    '{org} demande à consulter vos derniers loyers.',
  ],
  PAYOUT_PAID: [
    'Reversement envoyé',
    'Un reversement est parti vers votre compte.',
  ],
  PAYOUT_FAILED: ['Reversement échoué', 'Le reversement n’a pas abouti.'],
  STATEMENT_READY: [
    'Relevé disponible',
    'Un nouveau relevé de gérance est prêt.',
  ],
  LISTING_MODERATED: ['Annonce modérée', 'Votre annonce a été examinée.'],
  MESSAGE_RECEIVED: ['Nouveau message', 'Vous avez un nouveau message.'],
  NEW_MESSAGE: ['Nouveau message', 'Vous avez un nouveau message.'],
  AGENT_REMOVED: [
    'Un membre a quitté l’équipe',
    'Ses mandats sont à confier à un autre agent.',
  ],
  AGENCY_CLIENT_CRM_ADDED: [
    'Ajout à une agence',
    'Une agence vous a ajouté à ses clients.',
  ],
};

const DAY_LABEL = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
});

function dueDayLabel(iso: string): string | null {
  const date = new Date(iso);
  return iso && !Number.isNaN(date.getTime()) ? DAY_LABEL.format(date) : null;
}

export function notificationTitle(type: string): string {
  return TEXTS[type]?.[0] ?? 'Paradis Immo';
}

/** Phrase affichée. Ne montre jamais le contenu technique de la notification. */
export function notificationBody(
  type: string,
  payload: Record<string, unknown>,
): string {
  const org = stringField(payload, 'organizationName') || 'Une agence';
  const property = stringField(payload, 'propertyTitle');
  if (type === 'RENT_DUE_SOON') {
    const due = dueDayLabel(stringField(payload, 'dueDate'));
    if (due) return `Échéance le ${due}${property ? `, ${property}` : ''}.`;
  }
  if (type === 'RENT_OVERDUE') {
    const days = stringField(payload, 'daysOverdue');
    if (days) return `Votre loyer est en retard de ${days} jour${days === '1' ? '' : 's'}.`;
  }
  if (type === 'LISTING_MODERATED') {
    const reason = stringField(payload, 'reason');
    if (reason) return reason;
  }
  const text = TEXTS[type]?.[1];
  if (!text) {
    return (
      stringField(payload, 'body') ||
      stringField(payload, 'message') ||
      'Vous avez une nouvelle notification.'
    );
  }
  const sentence = text.replace('{org}', org);
  return property ? `${property} : ${sentence.charAt(0).toLowerCase()}${sentence.slice(1)}` : sentence;
}

export function notificationKind(type: string): NotificationKind {
  if (type.includes('VISIT')) return 'visit';
  if (type.includes('PAYMENT') || type.includes('RENT')) return 'payment';
  if (type.includes('MAINTENANCE')) return 'maintenance';
  if (type.includes('MANDATE') || type.includes('APPROVAL')) return 'mandate';
  return 'info';
}

export function notificationIcon(kind: NotificationKind): string {
  switch (kind) {
    case 'visit':
      return DASH_ICONS.calendar;
    case 'payment':
      return DASH_ICONS.wallet;
    case 'maintenance':
      return DASH_ICONS.wrench;
    case 'mandate':
      return DASH_ICONS.mandate;
    default:
      return DASH_ICONS.bell;
  }
}

export function formatNotificationTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = Date.now();
  const diffMs = now - date.getTime();
  const mins = Math.round(diffMs / 60_000);
  if (mins < 1) return 'À l’instant';
  if (mins < 60) return `Il y a ${mins} min`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `Il y a ${hours} h`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'Hier';
  if (days < 7) return `Il y a ${days} j`;
  return date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
  });
}

export function resolveNotificationHref(
  role: DashboardRole,
  type: string,
  payload: Record<string, unknown>,
): string | null {
  if (type === 'AGENT_REMOVED' && role === 'agent') return ROUTES.agent.team;
  if (type.startsWith('PAYOUT_') && role === 'owner') {
    return `${ROUTES.owner.payments}?tab=payouts`;
  }

  const conversationId = stringField(payload, 'conversationId');
  if (conversationId && role !== 'admin') {
    return ROUTES[role].conversation(conversationId);
  }
  const offerId = stringField(payload, 'offerId');
  if (offerId && role !== 'admin') return ROUTES[role].saleOffer(offerId);

  const inspectionId = stringField(payload, 'inspectionId');
  if (inspectionId && role !== 'admin') {
    return ROUTES[role].inspection(inspectionId);
  }

  const paymentId = stringField(payload, 'paymentId');
  if (paymentId) {
    if (role === 'owner') return ROUTES.owner.payment(paymentId);
    if (role === 'agent') return ROUTES.agent.payment(paymentId);
  }

  const ticketId =
    stringField(payload, 'ticketId') || stringField(payload, 'maintenanceId');
  if (ticketId) {
    if (role === 'owner') return ROUTES.owner.maintenanceTicket(ticketId);
    if (role === 'agent') return ROUTES.agent.maintenanceTicket(ticketId);
  }

  const leaseId = stringField(payload, 'leaseId');
  if (leaseId) {
    if (role === 'owner') return ROUTES.owner.lease(leaseId);
    if (role === 'agent') return ROUTES.agent.lease(leaseId);
  }

  const mandateId = stringField(payload, 'mandateId');
  if (mandateId) {
    if (role === 'owner') return ROUTES.owner.mandateDetail(mandateId);
    if (role === 'agent') return ROUTES.agent.mandate(mandateId);
  }

  const propertyId = stringField(payload, 'propertyId');
  if (propertyId) {
    if (role === 'owner') return ROUTES.owner.property(propertyId);
    if (role === 'agent') return ROUTES.agent.property(propertyId);
  }

  if (type.includes('VISIT')) {
    if (role === 'owner') return ROUTES.owner.visits;
    if (role === 'agent') return ROUTES.agent.visits;
  }
  if (type.includes('RENT') || type.includes('PAYMENT')) {
    if (role === 'owner') return ROUTES.owner.payments;
    if (role === 'agent') return ROUTES.agent.payments;
  }
  if (type.includes('MAINTENANCE')) {
    if (role === 'owner') return ROUTES.owner.maintenance;
    if (role === 'agent') return ROUTES.agent.maintenance;
  }
  if (type.includes('MANDATE') || type.includes('APPROVAL')) {
    if (role === 'owner') return ROUTES.owner.mandate;
    if (role === 'agent') return ROUTES.agent.mandates;
  }
  if (type === 'LISTING_MODERATED' && role === 'admin') {
    return ROUTES.admin.moderation;
  }

  return null;
}

export function mapNotification(
  row: PublicNotification,
  role: DashboardRole,
): NotificationView {
  const kind = notificationKind(row.type);
  return {
    id: row.id,
    kind,
    title: notificationTitle(row.type),
    body: notificationBody(row.type, row.payload),
    time: formatNotificationTime(row.createdAt),
    createdAt: row.createdAt,
    read: Boolean(row.readAt),
    href: resolveNotificationHref(role, row.type, row.payload),
    icon: notificationIcon(kind),
  };
}

export function notificationsPath(role: DashboardRole): string {
  return `/${role}/notifications`;
}

export async function listMyNotifications(): Promise<PublicNotification[]> {
  return apiFetch<PublicNotification[]>('/notifications/my');
}

export async function markNotificationRead(
  id: string,
): Promise<PublicNotification> {
  return apiFetch<PublicNotification>(`/notifications/${id}/read`, {
    method: 'PATCH',
  });
}

export async function markAllNotificationsRead(): Promise<{ updated: number }> {
  return apiFetch<{ updated: number }>('/notifications/my/read-all', {
    method: 'PATCH',
  });
}

export type NotificationDayGroup = {
  title: string;
  items: NotificationView[];
};

function dayKey(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'other';
  return date.toLocaleDateString('fr-CA'); // YYYY-MM-DD
}

function dayLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Autres';
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const key = dayKey(iso);
  if (key === dayKey(today.toISOString())) return "Aujourd'hui";
  if (key === dayKey(yesterday.toISOString())) return 'Hier';
  return date.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

export function groupNotificationsByDay(
  items: NotificationView[],
): NotificationDayGroup[] {
  const order: string[] = [];
  const map = new Map<string, NotificationDayGroup>();

  for (const item of items) {
    const key = dayKey(item.createdAt);
    let group = map.get(key);
    if (!group) {
      group = { title: dayLabel(item.createdAt), items: [] };
      map.set(key, group);
      order.push(key);
    }
    group.items.push(item);
  }

  return order.map((key) => map.get(key)!);
}
