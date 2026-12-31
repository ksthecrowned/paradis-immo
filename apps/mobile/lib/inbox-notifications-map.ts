import {
  resolveNotificationRoute,
  type NotificationDeepLink,
} from '@/lib/notification-routes';
import type { PublicInboxNotification } from '@/lib/inbox-notifications-types';

export type NotificationKind = 'visit' | 'payment' | 'favorite' | 'info';

export type InboxNotificationView = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  time: string;
  read: boolean;
  link: NotificationDeepLink | null;
};

function stringField(
  payload: Record<string, unknown>,
  key: string,
  fallback = '',
): string {
  const v = payload[key];
  return typeof v === 'string' ? v : fallback;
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
  DISPUTE_OPENED: [
    'Litige ouvert',
    'Une contestation de paiement est à examiner.',
  ],
  DISPUTE_RESOLVED: [
    'Réponse à votre contestation',
    'L’agence a répondu à votre contestation de paiement.',
  ],
  INSPECTION_TO_SIGN: [
    'État des lieux à signer',
    'Relisez-le, puis signez ou ajoutez vos réserves.',
  ],
  INSPECTION_SIGNED: [
    'État des lieux signé',
    'L’état des lieux est signé par les deux parties.',
  ],
  INSPECTION_RESERVE_ADDED: [
    'Réserve ajoutée',
    'Une réserve a été ajoutée à l’état des lieux.',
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
    'Un congé a été déposé sur le bail.',
  ],
  LEASE_NOTICE_WITHDRAWN: ['Congé annulé', 'Le bail continue comme avant.'],
  CO_TENANT_ADDED: ['Colocataire ajouté', 'Un colocataire rejoint le bail.'],
  AMENDMENT_PROPOSED: [
    'Avenant à signer',
    'Un avenant au bail attend votre signature.',
  ],
  AMENDMENT_APPLIED: ['Avenant appliqué', 'L’avenant au bail est en vigueur.'],
  DEPOSIT_DEDUCTION_PROPOSED: [
    'Retenue sur votre dépôt',
    'L’agence propose une retenue. Vous pouvez l’accepter ou la contester.',
  ],
  DEPOSIT_DEDUCTION_CONTESTED: [
    'Retenue contestée',
    'Une retenue sur le dépôt de garantie est contestée.',
  ],
  DEPOSIT_REFUND_DUE: [
    'Dépôt à rendre',
    'Le dépôt de garantie doit bientôt être rendu.',
  ],
  DEPOSIT_SETTLED: [
    'Dépôt de garantie soldé',
    'La somme à vous rendre est arrêtée.',
  ],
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

function dayLabel(iso: string): string | null {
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
    const due = dayLabel(stringField(payload, 'dueDate'));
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
  if (type.includes('FAVORITE')) return 'favorite';
  return 'info';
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

export function mapInboxNotification(
  row: PublicInboxNotification,
): InboxNotificationView {
  return {
    id: row.id,
    kind: notificationKind(row.type),
    title: notificationTitle(row.type),
    body: notificationBody(row.type, row.payload),
    time: formatNotificationTime(row.createdAt),
    read: Boolean(row.readAt),
    link: resolveNotificationRoute({
      type: row.type,
      ...row.payload,
    }),
  };
}
