/**
 * Données de démonstration, en complément de `seed.ts` : baux, loyers,
 * paiements, visites, tickets et candidature sur les biens de test.
 *
 *   bun run prisma:seed && bun run prisma:seed-demo
 *
 * Rejouable : les identifiants sont dérivés d'un nom stable. Refuse toute base
 * qui n'est pas locale.
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { createHash } from 'node:crypto';
import 'dotenv/config';
import { SEED_IDS } from './seed-ids';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL is not set');
const host = new URL(connectionString).hostname;
if (
  process.env.NODE_ENV === 'production' ||
  !['localhost', '127.0.0.1', '::1', '[::1]'].includes(host)
) {
  throw new Error('seed-demo : base locale uniquement.');
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

function id(name: string): string {
  const h = createHash('md5').update(`paradis-demo:${name}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const now = new Date();
/** Le `day` du mois décalé de `offset` mois, à midi UTC. */
function month(offset: number, day = 5): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, day, 12),
  );
}

/** Messages datés en minutes avant maintenant ; le dernier du client est non lu. */
async function seedConversation(
  key: string,
  input: {
    contextType: 'PROPERTY' | 'LEASE';
    contextId: string;
    propertyId: string;
    messages: Array<['CLIENT' | 'TEAM', minutesAgo: number, body: string]>;
  },
): Promise<void> {
  const clientUserId = SEED_IDS.userQaTenant;
  const at = (minutes: number): Date =>
    new Date(now.getTime() - minutes * 60_000);
  const last = input.messages[input.messages.length - 1];
  const { contextType, contextId, propertyId } = input;
  const conversation = await prisma.conversation.upsert({
    where: {
      contextType_contextId_clientUserId: {
        contextType,
        contextId,
        clientUserId,
      },
    },
    create: {
      id: id(`conversation:${key}`),
      contextType,
      contextId,
      propertyId,
      clientUserId,
      organizationId: SEED_IDS.orgParadisImmo,
    },
    update: {},
  });
  for (const [index, [side, minutes, body]] of input.messages.entries()) {
    const message = {
      conversationId: conversation.id,
      senderId: side === 'CLIENT' ? clientUserId : SEED_IDS.userAgent,
      body,
      createdAt: at(minutes),
    };
    const messageId = id(`message:${key}:${index}`);
    await prisma.message.upsert({
      where: { id: messageId },
      create: { id: messageId, ...message },
      update: message,
    });
  }
  await prisma.conversation.update({
    where: { id: conversation.id },
    data: { lastMessageAt: at(last[1]), lastMessagePreview: last[2] },
  });
}

async function seedOffer(
  key: string,
  propertyId: string,
  price: number,
): Promise<void> {
  const offerId = id(`offer:${key}`);
  const offer = {
    propertyId,
    buyerId: SEED_IDS.userQaTenant,
    authorSide: 'BUYER',
    price,
    currency: 'XAF',
    financing: 'INSTALLMENTS' as const,
    depositAmount: price / 5,
    installmentsCount: 12,
    conditions: 'Signature sous 45 jours, cuisine équipée incluse.',
    validUntil: new Date(now.getTime() + 6 * 86_400_000),
    status: 'SUBMITTED' as const,
    decidedAt: null,
    decidedById: null,
  };
  await prisma.saleOffer.upsert({
    where: { id: offerId },
    create: { id: offerId, ...offer },
    update: offer,
  });
}

async function seedLease(input: {
  key: string;
  propertyId: string;
  tenantId: string;
  rent: number;
  charges: number;
  /** Mois écoulés depuis le début du bail. */
  since: number;
  /** Derniers mois échus restés impayés. */
  unpaid: number;
}): Promise<void> {
  const leaseId = id(`lease:${input.key}`);
  const start = month(-input.since, 1);
  const lease = {
    propertyId: input.propertyId,
    tenantId: input.tenantId,
    startDate: start,
    endDate: month(24 - input.since, 1),
    monthlyRent: input.rent,
    chargesAmount: input.charges,
    currency: 'XAF',
    deposit: input.rent * 2,
    status: 'ACTIVE' as const,
    dueDay: 5,
    tenantSignedAt: start,
    landlordSignedAt: start,
    landlordSignedById: SEED_IDS.userOwner,
    activatedAt: start,
  };
  await prisma.lease.upsert({
    where: { id: leaseId },
    create: { id: leaseId, ...lease },
    update: lease,
  });

  // Dépôt versé à l'entrée : sans cette ligne, l'agence ne détient rien.
  const depositId = id(`schedule:${input.key}:deposit`);
  const depositLine = {
    leaseId,
    dueDate: start,
    kind: 'DEPOSIT' as const,
    amount: input.rent * 2,
    amountPaid: input.rent * 2,
    currency: 'XAF',
    status: 'PAID' as const,
  };
  await prisma.rentSchedule.upsert({
    where: { id: depositId },
    create: { id: depositId, ...depositLine },
    update: depositLine,
  });

  const total = input.rent + input.charges;
  for (let i = -input.since; i <= 2; i += 1) {
    const due = month(i);
    const elapsed = due < now;
    const paid = elapsed && i <= -input.unpaid;
    const scheduleId = id(`schedule:${input.key}:${due.toISOString()}`);
    const schedule = {
      leaseId,
      dueDate: due,
      amount: total,
      currency: 'XAF',
      rentPart: input.rent,
      chargesPart: input.charges,
      amountPaid: paid ? total : 0,
      periodStart: month(i, 1),
      periodEnd: month(i + 1, 0),
      status: paid
        ? ('PAID' as const)
        : elapsed
          ? ('OVERDUE' as const)
          : ('PENDING' as const),
    };
    await prisma.rentSchedule.upsert({
      where: { id: scheduleId },
      create: { id: scheduleId, ...schedule },
      update: schedule,
    });
    if (!paid) continue;

    const paymentId = id(`payment:${input.key}:${due.toISOString()}`);
    const mobile = i % 3 !== 0;
    const payment = {
      userId: input.tenantId,
      amount: total,
      currency: 'XAF',
      method: mobile ? ('MOBILE_MONEY' as const) : ('CASH' as const),
      provider: mobile ? ('MOMO' as const) : null,
      providerRef: mobile ? `MP${paymentId.slice(0, 8).toUpperCase()}` : null,
      status: 'VALIDATED' as const,
      validatedAt: due,
      validatedBy: mobile ? null : SEED_IDS.userAgent,
      createdAt: due,
    };
    await prisma.payment.upsert({
      where: { id: paymentId },
      create: {
        id: paymentId,
        reference: `DEMO-${paymentId.slice(0, 8)}`,
        idempotencyKey: `demo:${paymentId}`,
        ...payment,
        allocations: {
          create: {
            type: 'RENT_SCHEDULE',
            refId: scheduleId,
            rentScheduleId: scheduleId,
            amount: total,
          },
        },
      },
      update: payment,
    });
    // Le grand livre alimente le solde à reverser au propriétaire.
    for (const [type, amount, label] of [
      ['RENT_IN', total, 'Loyer encaissé'],
      ['FEE', -Math.round(input.rent * 0.08), 'Honoraires de gestion (8 %)'],
    ] as const) {
      const entry = {
        propertyId: input.propertyId,
        ownerOrgId: SEED_IDS.orgParadisImmo,
        agencyOrgId: SEED_IDS.orgParadisImmo,
        type,
        amount,
        currency: 'XAF',
        label,
        occurredAt: due,
      };
      await prisma.ledgerEntry.upsert({
        where: {
          sourceType_sourceId_type_propertyId: {
            sourceType: 'PAYMENT',
            sourceId: paymentId,
            type,
            propertyId: input.propertyId,
          },
        },
        create: { sourceType: 'PAYMENT', sourceId: paymentId, ...entry },
        update: entry,
      });
    }
  }
}

/** État des lieux d'entrée signé des deux côtés, base de la comparaison. */
async function seedCheckIn(key: string, monthsAgo: number): Promise<void> {
  const leaseId = id(`lease:${key}`);
  const at = month(-monthsAgo, 1);
  if (
    await prisma.inspection.findUnique({
      where: { leaseId_type: { leaseId, type: 'CHECK_IN' } },
    })
  ) {
    return;
  }
  await prisma.inspection.create({
    data: {
      id: id(`inspection:${key}`),
      leaseId,
      type: 'CHECK_IN',
      performedById: SEED_IDS.userAgent,
      performedAt: at,
      managerSignedAt: at,
      tenantSignedAt: at,
      reservesUntil: new Date(at.getTime() + 10 * 86_400_000),
      meters: { water: '1204', electricity: '8451' },
      keys: [
        { label: 'Porte d’entrée', count: 2 },
        { label: 'Portail', count: 1 },
      ],
      rooms: {
        create: [
          {
            name: 'Salon',
            position: 0,
            items: {
              create: [
                { label: 'Murs', condition: 'GOOD', photoKeys: [] },
                { label: 'Sol carrelé', condition: 'GOOD', photoKeys: [] },
                { label: 'Climatiseur', condition: 'NEW', photoKeys: [] },
              ],
            },
          },
          {
            name: 'Cuisine',
            position: 1,
            items: {
              create: [
                { label: 'Évier', condition: 'GOOD', photoKeys: [] },
                {
                  label: 'Plan de travail',
                  condition: 'WORN',
                  comment: 'Rayures près de la plaque.',
                  photoKeys: [],
                },
              ],
            },
          },
          {
            name: 'Chambre',
            position: 2,
            items: {
              create: [
                { label: 'Fenêtre', condition: 'GOOD', photoKeys: [] },
                { label: 'Placard', condition: 'GOOD', photoKeys: [] },
              ],
            },
          },
        ],
      },
    },
  });
}

async function seedStay(
  key: string,
  propertyId: string,
  startsInDays: number,
  status: 'CONFIRMED' | 'COMPLETED',
): Promise<void> {
  const rate = 45_000;
  const settings = {
    baseNightlyRate: rate,
    checkInFrom: '15:00',
    checkOutBefore: '11:00',
    houseRules: 'Logement non-fumeur. Pas de fête.',
    arrivalInstructions:
      'Le gardien vous remet les clés au portail. Le code Wi-Fi est affiché dans l’entrée.',
  };
  await prisma.stayListingSettings.upsert({
    where: { propertyId },
    create: { propertyId, ...settings },
    update: settings,
  });
  const day = (offset: number): Date => {
    const date = new Date(now.getTime() + offset * 86_400_000);
    date.setUTCHours(12, 0, 0, 0);
    return date;
  };
  const booking = {
    propertyId,
    userId: SEED_IDS.userQaTenant,
    startDate: day(startsInDays),
    endDate: day(startsInDays + 3),
    totalPrice: rate * 3,
    currency: 'XAF',
    status,
    guests: 2,
  };
  await prisma.booking.upsert({
    where: { id: id(`stay:${key}`) },
    create: { id: id(`stay:${key}`), ...booking },
    update: booking,
  });
}

async function seedVisit(
  key: string,
  propertyId: string,
  inHours: number,
  status: 'PENDING' | 'CONFIRMED',
): Promise<void> {
  const startAt = new Date(now.getTime() + inHours * 3_600_000);
  startAt.setUTCMinutes(0, 0, 0);
  const endAt = new Date(startAt.getTime() + 45 * 60_000);
  const slotId = id(`slot:${key}`);
  await prisma.visitSlot.upsert({
    where: { id: slotId },
    create: {
      id: slotId,
      propertyId,
      startAt,
      endAt,
      status: 'BOOKED',
      source: 'MANUAL',
    },
    update: { startAt, endAt, status: 'BOOKED' },
  });
  const booking = {
    slotId,
    propertyId,
    userId: SEED_IDS.userQaTenant,
    agentId: SEED_IDS.userAgent,
    agentOrganizationId: SEED_IDS.orgParadisImmo,
    status,
  };
  await prisma.visitBooking.upsert({
    where: { slotId },
    create: { id: id(`visit:${key}`), ...booking },
    update: booking,
  });
}

async function seedTicket(
  key: string,
  data: {
    propertyId: string;
    reporterId: string;
    title: string;
    description: string;
    priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
    status: 'OPEN' | 'IN_PROGRESS';
    category: 'PLUMBING' | 'ELECTRICAL';
  },
): Promise<void> {
  const ticketId = id(`ticket:${key}`);
  await prisma.maintenanceTicket.upsert({
    where: { id: ticketId },
    create: { id: ticketId, ...data },
    update: data,
  });
}

/** Compte du propriétaire et un premier reversement déjà parti. */
async function seedPayout(): Promise<void> {
  const org = await prisma.organization.findFirst({
    where: {
      type: 'OWNER',
      members: { some: { userId: SEED_IDS.userOwner, role: 'OWNER' } },
    },
    select: { id: true },
  });
  if (!org) return;
  const accountId = id('payout-account');
  await prisma.payoutAccount.upsert({
    where: { id: accountId },
    create: {
      id: accountId,
      organizationId: org.id,
      type: 'MOBILE_MONEY',
      provider: 'MOMO',
      phone: '+242060000003',
      holderName: 'Propriétaire Test',
      isDefault: true,
      verifiedAt: month(-6, 2),
    },
    update: {},
  });
  await prisma.payout.upsert({
    where: { id: id('payout:1') },
    create: {
      id: id('payout:1'),
      organizationId: org.id,
      payoutAccountId: accountId,
      amount: 850_000,
      currency: 'XAF',
      kind: 'OWNER_NET',
      status: 'PAID',
      providerRef: 'DEMO-VIR-001',
      createdAt: month(-1, 10),
      paidAt: month(-1, 10),
    },
    update: {},
  });
}

async function main(): Promise<void> {
  await seedLease({
    key: 'centre-ville',
    propertyId: SEED_IDS.propRentLong,
    tenantId: SEED_IDS.userQaTenant,
    rent: 100_000,
    charges: 5_000,
    since: 9,
    unpaid: 1,
  });
  await seedLease({
    key: 'lumumba',
    propertyId: SEED_IDS.propRentSoon,
    tenantId: SEED_IDS.userTenant,
    rent: 75_000,
    charges: 0,
    since: 14,
    unpaid: 0,
  });
  await seedCheckIn('centre-ville', 9);
  await seedStay('a-venir', SEED_IDS.propShort, 1, 'CONFIRMED');
  await seedStay('passe', SEED_IDS.propShort, -20, 'COMPLETED');
  await seedVisit('villa-1', SEED_IDS.propSale, 2, 'CONFIRMED');
  await seedVisit('villa-2', SEED_IDS.propSale, 26, 'PENDING');
  await seedVisit('duplex', SEED_IDS.propUnderOffer, 50, 'PENDING');
  await seedTicket('fuite', {
    propertyId: SEED_IDS.propRentLong,
    reporterId: SEED_IDS.userQaTenant,
    title: 'Fuite sous l’évier de la cuisine',
    description:
      'L’eau goutte depuis hier soir, même robinet fermé. Un seau est en place.',
    priority: 'HIGH',
    status: 'OPEN',
    category: 'PLUMBING',
  });
  await seedTicket('prise', {
    propertyId: SEED_IDS.propRentSoon,
    reporterId: SEED_IDS.userTenant,
    title: 'Prise du salon hors service',
    description: 'La prise près de la fenêtre ne fonctionne plus.',
    priority: 'MEDIUM',
    status: 'IN_PROGRESS',
    category: 'ELECTRICAL',
  });
  const applicationId = id('application:lumumba');
  await prisma.rentalApplication.upsert({
    where: { id: applicationId },
    create: {
      id: applicationId,
      propertyId: SEED_IDS.propRentSoon,
      applicantId: SEED_IDS.userQaTenant,
      desiredMoveIn: month(2, 1),
      occupants: 2,
      occupation: 'Technicien portuaire',
      declaredIncome: 420_000,
      message: 'Le quartier est proche de mon travail, je suis disponible.',
      status: 'SUBMITTED',
    },
    update: { status: 'SUBMITTED' },
  });
  await seedConversation('annonce', {
    contextType: 'PROPERTY',
    contextId: SEED_IDS.propSale,
    propertyId: SEED_IDS.propSale,
    messages: [
      ['CLIENT', 190, 'Bonjour, la villa est-elle toujours disponible ?'],
      ['TEAM', 170, 'Bonjour, oui. Vous pouvez la visiter dès cette semaine.'],
      ['CLIENT', 12, 'Très bien. Le jardin est-il compris dans les 180 m² ?'],
    ],
  });
  await seedConversation('bail', {
    contextType: 'LEASE',
    contextId: id('lease:centre-ville'),
    propertyId: SEED_IDS.propRentLong,
    messages: [
      ['CLIENT', 2900, 'Bonjour, le plombier passe à quelle heure demain ?'],
      ['TEAM', 2880, 'Bonjour, entre 9 h et 11 h. Il vous appellera en arrivant.'],
    ],
  });
  await seedPayout();
  await seedOffer('villa', SEED_IDS.propSale, 62_000_000);
  console.log(
    '✓ Démo : 2 baux, loyers et paiements, 1 état des lieux, 2 séjours, 3 visites, 2 tickets, 1 candidature, 2 conversations, 1 offre, 1 reversement',
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());
