import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  MemberStatus,
  OrganizationType,
  OrgMemberRole,
  PayoutAccount,
  PaymentProvider,
  PaymentStatus,
  Prisma,
  PayoutStatus,
  RentScheduleKind,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogService } from '../common/audit-log.service';
import { EventPublisher } from '../events/event.publisher';
import { DOMAIN_EVENTS } from '../events/event.types';

/**
 * Les virements sont simulés en développement et dans les tests seulement.
 * `PAYOUT_SIMULATION=true|false` force le choix.
 */
export function payoutSimulated(): boolean {
  const forced = process.env.PAYOUT_SIMULATION;
  if (forced) return forced === 'true';
  return process.env.NODE_ENV !== 'production';
}

export interface PayoutSettingsPublic {
  payoutFrequency: string;
  minPayoutAmount: string;
  /** Qui vérifie un compte : un code saisi (simulation) ou la plateforme. */
  verification: 'CODE' | 'PLATFORM';
}

export interface RequestPayoutInput {
  payoutAccountId?: string;
}

export interface ListPayoutsQuery {
  status?: PayoutStatus;
  page?: number;
  pageSize?: number;
}

interface PayoutAccountRelation {
  id: string;
  type: string;
  provider: string | null;
  phone: string | null;
  bankName: string | null;
  accountNumber: string | null;
  holderName: string;
  isDefault: boolean;
}

export interface PayoutPublic {
  id: string;
  organizationId: string;
  payoutAccountId: string;
  amount: string;
  fee: string;
  currency: string;
  kind: string;
  status: string;
  providerRef: string | null;
  failureReason: string | null;
  createdAt: string;
  paidAt: string | null;
  account: {
    id: string;
    type: string;
    holderName: string;
    bankName: string | null;
    /** Numéro masqué : `+24207***61` ou `****1234`. */
    masked: string;
    isDefault: boolean;
  } | null;
}

export interface PayoutAccountPublic {
  id: string;
  organizationId: string;
  type: string;
  provider: string | null;
  phone: string | null;
  bankName: string | null;
  accountNumber: string | null;
  holderName: string;
  verifiedAt: string | null;
  isDefault: boolean;
  createdAt: string;
}

type PayoutWithAccount = {
  id: string;
  organizationId: string;
  payoutAccountId: string;
  amount: Prisma.Decimal;
  fee: Prisma.Decimal;
  currency: string;
  kind: string;
  status: PayoutStatus;
  providerRef: string | null;
  failureReason: string | null;
  createdAt: Date;
  paidAt: Date | null;
  payoutAccount: PayoutAccountRelation | null;
};

/**
 * Spec 05 — reversements aux propriétaires.
 *
 * Solde = somme signée du grand livre (03) sur les organisations détenues par
 * l'utilisateur, HORS écritures rattachées à un paiement en litige ouvert,
 * et HORS reversements déjà engagés (PENDING / PROCESSING / PAID) afin de ne
 * jamais reverser la même somme deux fois (le ledger ne porte pas d'écriture
 * `PAYOUT` : elle serait ambiguë au niveau propriété, les reversements étant
 * engagés au niveau organisation).
 *
 * Le virement fournisseur est simulé en sandbox : un mobile money se
 * terminant par `9999` ou un compte bancaire se terminant par `0000`
 * échoue (statut FAILED, non retenté automatiquement — notifié à la finance
 * via `PAYOUT_FAILED`).
 */
@Injectable()
export class PayoutsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventPublisher,
    private readonly audit: AuditLogService,
  ) {}

  // -------------------------------------------------------------------------
  // Solde
  // -------------------------------------------------------------------------

  /**
   * Organisations dont l'utilisateur peut recevoir l'argent : seulement des
   * organisations de propriétaire. Un bien créé par une agence vit dans
   * l'organisation de l'agence, à côté des biens d'autres clients : en être
   * propriétaire ne donne aucun droit sur le solde de l'agence.
   */
  async ownerOrgIds(userId: string): Promise<string[]> {
    const rows = await this.prisma.organization.findMany({
      where: {
        type: OrganizationType.OWNER,
        OR: [
          {
            members: {
              some: {
                userId,
                status: MemberStatus.ACTIVE,
                role: { in: [OrgMemberRole.OWNER, OrgMemberRole.ADMIN] },
              },
            },
          },
          { properties: { some: { ownerId: userId } } },
        ],
      },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
      take: 500,
    });
    return rows.map((r) => r.id);
  }

  /**
   * Biens dont les revenus reviennent à ces organisations : les leurs, plus
   * ceux que leur propriétaire possède dans une organisation d'agence. Ces
   * derniers comptent une seule fois, dans sa plus ancienne organisation.
   */
  private async payableProperties(orgIds: string[]): Promise<string[]> {
    const owners = await this.prisma.organizationMember.findMany({
      where: {
        organizationId: { in: orgIds },
        role: OrgMemberRole.OWNER,
        status: MemberStatus.ACTIVE,
        organization: { type: OrganizationType.OWNER },
      },
      select: { userId: true },
    });
    const primary: string[] = [];
    for (const userId of new Set(owners.map((o) => o.userId))) {
      const first = (await this.ownerOrgIds(userId))[0];
      if (first && orgIds.includes(first)) primary.push(userId);
    }
    const rows = await this.prisma.property.findMany({
      where: {
        OR: [
          {
            organizationId: { in: orgIds },
            organization: { type: OrganizationType.OWNER },
          },
          {
            ownerId: { in: primary },
            organization: { type: { not: OrganizationType.OWNER } },
          },
        ],
      },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  /**
   * Solde net du ledger, hors montants en litige, hors dépôts de garantie
   * encore détenus pour un locataire et hors reversements déjà engagés.
   */
  async availableBalance(ownerOrgIds: string[]): Promise<{
    balance: Prisma.Decimal;
    currency: string;
    disputedAmount: Prisma.Decimal;
    heldDeposits: Prisma.Decimal;
  }> {
    const zero = new Prisma.Decimal(0);
    const propertyIds =
      ownerOrgIds.length > 0 ? await this.payableProperties(ownerOrgIds) : [];
    if (propertyIds.length === 0) {
      return {
        balance: zero,
        currency: 'XAF',
        disputedAmount: zero,
        heldDeposits: zero,
      };
    }

    const rows = await this.prisma.ledgerEntry.findMany({
      where: { propertyId: { in: propertyIds } },
      select: {
        amount: true,
        currency: true,
        type: true,
        sourceType: true,
        sourceId: true,
      },
      orderBy: { occurredAt: 'desc' },
    });
    const paymentIds = [
      ...new Set(
        rows.filter((r) => r.sourceType === 'PAYMENT').map((r) => r.sourceId),
      ),
    ];
    const disputedIds = new Set(
      (
        await this.prisma.payment.findMany({
          where: {
            id: { in: paymentIds },
            OR: [
              // Litige accepté : le remboursement n'est pas encore parti.
              { status: PaymentStatus.DISPUTED },
              {
                disputes: {
                  some: {
                    status: { in: ['OPEN', 'AWAITING_MANAGER', 'ESCALATED'] },
                  },
                },
              },
            ],
          },
          select: { id: true },
        })
      ).map((p) => p.id),
    );

    let balance = zero;
    let disputedAmount = zero;
    for (const row of rows) {
      if (row.sourceType === 'PAYMENT' && disputedIds.has(row.sourceId)) {
        disputedAmount = disputedAmount.add(row.amount);
      } else {
        balance = balance.add(row.amount);
      }
    }

    const held = await this.prisma.paymentAllocation.aggregate({
      where: {
        paymentId: {
          in: rows
            .filter(
              (r) => r.type === 'DEPOSIT_IN' && !disputedIds.has(r.sourceId),
            )
            .map((r) => r.sourceId),
        },
        rentSchedule: {
          kind: RentScheduleKind.DEPOSIT,
          lease: {
            propertyId: { in: propertyIds },
            depositSettlement: { is: null },
          },
        },
      },
      _sum: { amount: true },
    });
    const heldDeposits = held._sum.amount ?? zero;

    const engaged = await this.prisma.payout.aggregate({
      where: {
        organizationId: { in: ownerOrgIds },
        status: {
          in: [
            PayoutStatus.PENDING,
            PayoutStatus.PROCESSING,
            PayoutStatus.PAID,
          ],
        },
      },
      _sum: { amount: true },
    });
    balance = balance.sub(heldDeposits).sub(engaged._sum.amount ?? zero);

    return {
      balance,
      currency: rows[0]?.currency ?? 'XAF',
      disputedAmount,
      heldDeposits,
    };
  }

  /** GET payouts/balance — ce que le propriétaire peut recevoir, et pourquoi. */
  async myBalance(userId: string): Promise<{
    organizationId: string | null;
    balance: string;
    currency: string;
    disputedAmount: string;
    heldDeposits: string;
    pendingAmount: string;
    minPayoutAmount: string;
    payoutFrequency: string;
    hasVerifiedAccount: boolean;
  }> {
    const orgIds = await this.ownerOrgIds(userId);
    // Même choix que `requestPayout` : l'organisation du compte utilisé.
    const account = await this.findPayoutAccount(orgIds);
    const orgId = account?.organizationId ?? orgIds[0] ?? null;
    const [solde, org, pending] = await Promise.all([
      this.availableBalance(orgId ? [orgId] : []),
      orgId
        ? this.prisma.organization.findUnique({
            where: { id: orgId },
            select: { minPayoutAmount: true, payoutFrequency: true },
          })
        : null,
      this.prisma.payout.aggregate({
        where: {
          organizationId: orgId ?? '',
          status: { in: [PayoutStatus.PENDING, PayoutStatus.PROCESSING] },
        },
        _sum: { amount: true },
      }),
    ]);
    return {
      organizationId: orgId,
      balance: solde.balance.toString(),
      currency: solde.currency,
      disputedAmount: solde.disputedAmount.toString(),
      heldDeposits: solde.heldDeposits.toString(),
      pendingAmount: (pending._sum.amount ?? 0).toString(),
      minPayoutAmount: (org?.minPayoutAmount ?? 0).toString(),
      payoutFrequency: org?.payoutFrequency ?? 'MONTHLY',
      hasVerifiedAccount: account !== null,
    };
  }

  private findPayoutAccount(orgIds: string[]): Promise<PayoutAccount | null> {
    return this.prisma.payoutAccount.findFirst({
      where: { organizationId: { in: orgIds }, verifiedAt: { not: null } },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
  }

  /**
   * Engage tout le solde disponible, sous verrou : deux demandes simultanées
   * ne peuvent pas reverser la même somme.
   */
  private async engageBalance(
    organizationId: string,
    payoutAccountId: string,
  ): Promise<
    | { payout: PayoutWithAccount }
    | { refused: 'IN_PROGRESS' }
    | { refused: 'BELOW_MINIMUM'; balance: string; min: string }
  > {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Organization" WHERE id = ${organizationId} FOR UPDATE`;
      const open = await tx.payout.count({
        where: {
          organizationId,
          status: { in: [PayoutStatus.PENDING, PayoutStatus.PROCESSING] },
        },
      });
      if (open > 0) return { refused: 'IN_PROGRESS' };
      const org = await tx.organization.findUniqueOrThrow({
        where: { id: organizationId },
        select: { minPayoutAmount: true },
      });
      const { balance, currency } = await this.availableBalance([
        organizationId,
      ]);
      if (balance.lte(0) || balance.lt(org.minPayoutAmount)) {
        return {
          refused: 'BELOW_MINIMUM',
          balance: balance.toString(),
          min: org.minPayoutAmount.toString(),
        };
      }
      const payout = await tx.payout.create({
        data: {
          organizationId,
          payoutAccountId,
          amount: balance,
          currency,
          kind: 'OWNER_NET',
          status: PayoutStatus.PENDING,
        },
        include: { payoutAccount: true },
      });
      return { payout };
    });
  }

  // -------------------------------------------------------------------------
  // Reversement à la demande
  // -------------------------------------------------------------------------

  async requestPayout(
    userId: string,
    input: RequestPayoutInput,
  ): Promise<PayoutPublic> {
    const orgIds = await this.ownerOrgIds(userId);
    if (orgIds.length === 0) {
      throw new ForbiddenException({
        code: 'NOT_OWNER',
        message: 'Only a property owner can request a payout',
      });
    }

    let account: PayoutAccount | null = null;
    if (input.payoutAccountId) {
      account = await this.prisma.payoutAccount.findUnique({
        where: { id: input.payoutAccountId },
      });
      if (!account || !orgIds.includes(account.organizationId)) {
        throw new NotFoundException({
          code: 'PAYOUT_ACCOUNT_NOT_FOUND',
          message: 'Payout account not found',
        });
      }
      if (!account.verifiedAt) {
        throw new BadRequestException({
          code: 'PAYOUT_ACCOUNT_NOT_VERIFIED',
          message: 'The payout account must be verified first',
        });
      }
    } else {
      account = await this.findPayoutAccount(orgIds);
      if (!account) {
        throw new BadRequestException({
          code: 'NO_VERIFIED_PAYOUT_ACCOUNT',
          message: 'No verified payout account on this portfolio',
        });
      }
    }

    const result = await this.engageBalance(account.organizationId, account.id);
    if ('payout' in result) return this.executePayout(result.payout);
    if (result.refused === 'IN_PROGRESS') {
      throw new ConflictException({
        code: 'PAYOUT_IN_PROGRESS',
        message: 'Un reversement est déjà en cours.',
      });
    }
    throw new BadRequestException({
      code: 'MINIMUM_PAYOUT_NOT_REACHED',
      message: 'Le solde disponible est inférieur au montant minimum.',
      balance: result.balance,
      minPayoutAmount: result.min,
    });
  }

  /**
   * PENDING → PROCESSING → PAID | FAILED. En sandbox, un compte « piège »
   * (mobile money se terminant par 9999, compte bancaire se terminant par
   * 0000) échoue : l'échec n'est jamais retenté automatiquement.
   */
  async executePayout(payout: PayoutWithAccount): Promise<PayoutPublic> {
    // Aucun virement automatique n'est branché. Hors simulation, le
    // reversement attend : l'équipe finance vire, puis confirme avec la
    // référence. Rien n'est jamais marqué « versé » sans mouvement d'argent.
    if (!payoutSimulated()) return this.toPublic(payout);
    const processing = await this.prisma.payout.update({
      where: { id: payout.id },
      data: { status: PayoutStatus.PROCESSING },
      include: { payoutAccount: true },
    });
    const account = processing.payoutAccount;
    const trap =
      (account?.type === 'MOBILE_MONEY' &&
        (account.phone ?? '').endsWith('9999')) ||
      (account?.type === 'BANK' &&
        (account.accountNumber ?? '').endsWith('0000'));

    if (trap) {
      const failed = await this.prisma.payout.update({
        where: { id: payout.id },
        data: {
          status: PayoutStatus.FAILED,
          failureReason: 'SANDBOX_TRANSFER_FAILED',
        },
        include: { payoutAccount: true },
      });
      await this.events.emit(DOMAIN_EVENTS.PAYOUT_FAILED, {
        payoutId: failed.id,
        organizationId: failed.organizationId,
        amount: failed.amount.toString(),
        currency: failed.currency,
        reason: 'SANDBOX_TRANSFER_FAILED',
      });
      return this.toPublic(failed);
    }

    const paid = await this.prisma.payout.update({
      where: { id: payout.id },
      data: {
        status: PayoutStatus.PAID,
        paidAt: new Date(),
        providerRef: `po_${randomUUID().replace(/-/g, '').slice(0, 16)}`,
        failureReason: null,
      },
      include: { payoutAccount: true },
    });
    await this.events.emit(DOMAIN_EVENTS.PAYOUT_PAID, {
      payoutId: paid.id,
      organizationId: paid.organizationId,
      amount: paid.amount.toString(),
      currency: paid.currency,
      reason: null,
    });
    return this.toPublic(paid);
  }

  // -------------------------------------------------------------------------
  // Listes
  // -------------------------------------------------------------------------

  async listMine(
    userId: string,
    query: ListPayoutsQuery,
  ): Promise<{
    data: PayoutPublic[];
    meta: { total: number; page: number; pageSize: number; totalPages: number };
  }> {
    const orgIds = await this.ownerOrgIds(userId);
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
    if (orgIds.length === 0) {
      return { data: [], meta: { total: 0, page, pageSize, totalPages: 1 } };
    }
    const where: Prisma.PayoutWhereInput = {
      organizationId: { in: orgIds },
      ...(query.status ? { status: query.status } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.payout.count({ where }),
      this.prisma.payout.findMany({
        where,
        include: { payoutAccount: true },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return {
      data: rows.map((r) => this.toPublic(r)),
      meta: {
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize) || 1),
      },
    };
  }

  async listAdmin(query: ListPayoutsQuery): Promise<{
    data: Array<
      PayoutPublic & { organizationName: string; destination: string | null }
    >;
    meta: { total: number; page: number; pageSize: number; totalPages: number };
  }> {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
    const where: Prisma.PayoutWhereInput = {
      ...(query.status ? { status: query.status } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.payout.count({ where }),
      this.prisma.payout.findMany({
        where,
        include: {
          payoutAccount: true,
          organization: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return {
      data: rows.map((r) => ({
        ...this.toPublic(r),
        organizationName: r.organization.name,
        // Numéro complet : c'est lui qu'il faut saisir pour virer.
        destination: r.payoutAccount.phone ?? r.payoutAccount.accountNumber,
      })),
      meta: {
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize) || 1),
      },
    };
  }

  /** POST admin/payouts/:id/confirm — le virement est parti, avec sa référence. */
  async confirmPayout(
    payoutId: string,
    adminId: string,
    reference: string,
  ): Promise<PayoutPublic> {
    const paid = await this.closePayout(payoutId, adminId, {
      status: PayoutStatus.PAID,
      paidAt: new Date(),
      providerRef: reference.trim(),
      failureReason: null,
    });
    await this.events.emit(DOMAIN_EVENTS.PAYOUT_PAID, {
      payoutId: paid.id,
      organizationId: paid.organizationId,
      amount: paid.amount.toString(),
      currency: paid.currency,
      reason: null,
    });
    return this.toPublic(paid);
  }

  /** POST admin/payouts/:id/fail — le virement est impossible, avec le motif. */
  async failPayout(
    payoutId: string,
    adminId: string,
    reason: string,
  ): Promise<PayoutPublic> {
    const failed = await this.closePayout(payoutId, adminId, {
      status: PayoutStatus.FAILED,
      failureReason: reason.trim(),
    });
    await this.events.emit(DOMAIN_EVENTS.PAYOUT_FAILED, {
      payoutId: failed.id,
      organizationId: failed.organizationId,
      amount: failed.amount.toString(),
      currency: failed.currency,
      reason: failed.failureReason,
    });
    return this.toPublic(failed);
  }

  private async closePayout(
    payoutId: string,
    adminId: string,
    data: {
      status: PayoutStatus;
      paidAt?: Date;
      providerRef?: string;
      failureReason: string | null;
    },
  ): Promise<PayoutWithAccount> {
    return this.prisma.$transaction(async (tx) => {
      // Garde sur le statut : deux confirmations n'en font qu'une.
      const { count } = await tx.payout.updateMany({
        where: {
          id: payoutId,
          status: { in: [PayoutStatus.PENDING, PayoutStatus.PROCESSING] },
        },
        data,
      });
      if (count === 0) {
        throw new ConflictException({
          code: 'PAYOUT_NOT_PENDING',
          message: 'Ce reversement n’est plus en attente.',
        });
      }
      await this.audit.recordIn(tx, {
        actorId: adminId,
        action: `payout.${data.status.toLowerCase()}`,
        targetType: 'Payout',
        targetId: payoutId,
        after: {
          status: data.status,
          providerRef: data.providerRef ?? null,
          failureReason: data.failureReason,
        },
      });
      return tx.payout.findUniqueOrThrow({
        where: { id: payoutId },
        include: { payoutAccount: true },
      });
    });
  }

  /** GET admin/payout-accounts — comptes que la plateforme doit vérifier. */
  async listUnverifiedAccounts(): Promise<
    Array<PayoutAccountPublic & { organizationName: string }>
  > {
    const rows = await this.prisma.payoutAccount.findMany({
      where: { verifiedAt: null },
      include: { organization: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });
    return rows.map((r) => ({
      ...this.toPublicAccount(r),
      organizationName: r.organization.name,
    }));
  }

  /** POST admin/payout-accounts/:id/verify — titulaire et numéro contrôlés. */
  async adminVerifyAccount(
    accountId: string,
    adminId: string,
  ): Promise<PayoutAccountPublic> {
    const updated = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.payoutAccount.updateMany({
        where: { id: accountId, verifiedAt: null },
        data: { verifiedAt: new Date() },
      });
      if (count === 0) {
        throw new ConflictException({
          code: 'PAYOUT_ACCOUNT_NOT_PENDING',
          message: 'Ce compte n’est plus à vérifier.',
        });
      }
      await this.audit.recordIn(tx, {
        actorId: adminId,
        action: 'payout_account.verify',
        targetType: 'PayoutAccount',
        targetId: accountId,
      });
      return tx.payoutAccount.findUniqueOrThrow({ where: { id: accountId } });
    });
    return this.toPublicAccount(updated);
  }

  /** POST admin/payouts/:id/retry — relance manuelle d'un reversement. */
  async retry(payoutId: string): Promise<PayoutPublic> {
    const payout = await this.prisma.payout.findUnique({
      where: { id: payoutId },
      include: { payoutAccount: true },
    });
    if (!payout) {
      throw new NotFoundException({
        code: 'PAYOUT_NOT_FOUND',
        message: 'Payout not found',
      });
    }
    if (payout.status !== PayoutStatus.FAILED) {
      throw new BadRequestException({
        code: 'PAYOUT_NOT_RETRYABLE',
        message: 'Seul un reversement échoué peut être relancé.',
      });
    }
    // Entre-temps, un autre reversement a pu verser la même somme.
    const { balance } = await this.availableBalance([payout.organizationId]);
    if (balance.lt(payout.amount)) {
      throw new ConflictException({
        code: 'PAYOUT_ALREADY_COVERED',
        message:
          'Le solde ne couvre plus ce reversement : la somme a déjà été versée ou n’est plus due.',
      });
    }
    const reset = await this.prisma.payout.update({
      where: { id: payoutId },
      data: { status: PayoutStatus.PENDING, failureReason: null },
      include: { payoutAccount: true },
    });
    return this.executePayout(reset);
  }

  // -------------------------------------------------------------------------
  // Cron mensuel (le 10)
  // -------------------------------------------------------------------------

  /**
   * Cron mensuel du 10. Un scope d'organisations peut être passé (utile aux
   * specs et aux reprises limitées) : la base est partagée, et un balayage
   * global des orgas résiduelles peut dépasser largement 30 s.
   */
  async runMonthlyPayouts(scope?: string[]): Promise<{
    orgs: number;
    created: number;
    paid: number;
    failed: number;
  }> {
    const orgs = await this.prisma.organization.findMany({
      where: {
        type: OrganizationType.OWNER,
        payoutFrequency: 'MONTHLY',
        ...(scope && scope.length > 0 ? { id: { in: scope } } : {}),
      },
      select: { id: true },
    });
    let created = 0;
    let paid = 0;
    let failed = 0;
    for (const org of orgs) {
      const account = await this.findPayoutAccount([org.id]);
      if (!account) continue;
      const result = await this.engageBalance(org.id, account.id);
      if (!('payout' in result)) continue;
      created += 1;
      const { status } = await this.executePayout(result.payout);
      if (status === 'PAID') paid += 1;
      else if (status === 'FAILED') failed += 1;
    }
    return { orgs: orgs.length, created, paid, failed };
  }

  // -------------------------------------------------------------------------
  // Comptes de reversement
  // -------------------------------------------------------------------------

  async listAccounts(
    userId: string,
    orgId: string,
  ): Promise<PayoutAccountPublic[]> {
    await this.assertCanManageAccounts(userId, orgId);
    const rows = await this.prisma.payoutAccount.findMany({
      where: { organizationId: orgId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
    return rows.map((r) => this.toPublicAccount(r));
  }

  async createAccount(
    userId: string,
    orgId: string,
    input: {
      type: 'MOBILE_MONEY' | 'BANK';
      provider?: PaymentProvider;
      phone?: string;
      bankName?: string;
      accountNumber?: string;
      holderName: string;
      isDefault?: boolean;
    },
  ): Promise<PayoutAccountPublic> {
    await this.assertCanManageAccounts(userId, orgId);
    if (input.type === 'MOBILE_MONEY' && !input.phone) {
      throw new BadRequestException({
        code: 'PHONE_REQUIRED',
        message: 'A mobile money account needs a phone number',
      });
    }
    if (input.type === 'BANK' && (!input.bankName || !input.accountNumber)) {
      throw new BadRequestException({
        code: 'BANK_DETAILS_REQUIRED',
        message: 'A bank account needs a bank name and an account number',
      });
    }

    const created = await this.prisma.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.payoutAccount.updateMany({
          where: { organizationId: orgId },
          data: { isDefault: false },
        });
      }
      return tx.payoutAccount.create({
        data: {
          organizationId: orgId,
          type: input.type,
          provider:
            input.type === 'MOBILE_MONEY' ? (input.provider ?? null) : null,
          phone: input.type === 'MOBILE_MONEY' ? (input.phone ?? null) : null,
          bankName: input.type === 'BANK' ? (input.bankName ?? null) : null,
          accountNumber:
            input.type === 'BANK' ? (input.accountNumber ?? null) : null,
          holderName: input.holderName,
          isDefault: input.isDefault ?? false,
        },
      });
    });
    return this.toPublicAccount(created);
  }

  async updateAccount(
    userId: string,
    orgId: string,
    accountId: string,
    input: { isDefault?: boolean; holderName?: string },
  ): Promise<PayoutAccountPublic> {
    await this.assertCanManageAccounts(userId, orgId);
    const account = await this.prisma.payoutAccount.findFirst({
      where: { id: accountId, organizationId: orgId },
    });
    if (!account) {
      throw new NotFoundException({
        code: 'PAYOUT_ACCOUNT_NOT_FOUND',
        message: 'Payout account not found',
      });
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.payoutAccount.updateMany({
          where: { organizationId: orgId, id: { not: accountId } },
          data: { isDefault: false },
        });
      }
      return tx.payoutAccount.update({
        where: { id: accountId },
        data: {
          ...(input.isDefault !== undefined
            ? { isDefault: input.isDefault }
            : {}),
          ...(input.holderName !== undefined
            ? {
                holderName: input.holderName,
                // Un autre titulaire est un autre compte à contrôler.
                ...(input.holderName !== account.holderName
                  ? { verifiedAt: null }
                  : {}),
              }
            : {}),
        },
      });
    });
    return this.toPublicAccount(updated);
  }

  /**
   * Vérification sandbox : code `1` (micro-dépôt de 1 XAF) ou `000000`
   * (OTP fournisseur simulé).
   */
  async verifyAccount(
    userId: string,
    orgId: string,
    accountId: string,
    code: string,
  ): Promise<PayoutAccountPublic> {
    await this.assertCanManageAccounts(userId, orgId);
    const account = await this.prisma.payoutAccount.findFirst({
      where: { id: accountId, organizationId: orgId },
    });
    if (!account) {
      throw new NotFoundException({
        code: 'PAYOUT_ACCOUNT_NOT_FOUND',
        message: 'Payout account not found',
      });
    }
    if (!payoutSimulated()) {
      throw new BadRequestException({
        code: 'PAYOUT_VERIFICATION_BY_PLATFORM',
        message: 'Paradis Immo vérifie ce compte. Vous n’avez rien à saisir.',
      });
    }
    if (code !== '1' && code !== '000000') {
      throw new BadRequestException({
        code: 'INVALID_VERIFICATION_CODE',
        message: 'Code de vérification faux.',
      });
    }
    const updated = await this.prisma.payoutAccount.update({
      where: { id: accountId },
      data: { verifiedAt: new Date() },
    });
    return this.toPublicAccount(updated);
  }

  async deleteAccount(
    userId: string,
    orgId: string,
    accountId: string,
  ): Promise<{ id: string }> {
    await this.assertCanManageAccounts(userId, orgId);
    const account = await this.prisma.payoutAccount.findFirst({
      where: { id: accountId, organizationId: orgId },
      select: { id: true },
    });
    if (!account) {
      throw new NotFoundException({
        code: 'PAYOUT_ACCOUNT_NOT_FOUND',
        message: 'Payout account not found',
      });
    }
    try {
      await this.prisma.payoutAccount.delete({ where: { id: accountId } });
    } catch {
      throw new ConflictException({
        code: 'PAYOUT_ACCOUNT_IN_USE',
        message: 'This account is referenced by existing payouts',
      });
    }
    return { id: accountId };
  }

  /** GET organizations/:id/payout-settings */
  async getSettings(
    userId: string,
    orgId: string,
  ): Promise<PayoutSettingsPublic> {
    await this.assertCanManageAccounts(userId, orgId);
    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: orgId },
      select: { payoutFrequency: true, minPayoutAmount: true },
    });
    return {
      payoutFrequency: org.payoutFrequency,
      minPayoutAmount: new Prisma.Decimal(org.minPayoutAmount).toString(),
      verification: payoutSimulated() ? 'CODE' : 'PLATFORM',
    };
  }

  /** PATCH organizations/:id/payout-settings */
  async updateSettings(
    userId: string,
    orgId: string,
    input: {
      payoutFrequency?: 'MONTHLY' | 'ON_DEMAND';
      minPayoutAmount?: number;
    },
  ): Promise<PayoutSettingsPublic> {
    await this.assertCanManageAccounts(userId, orgId);
    const org = await this.prisma.organization.update({
      where: { id: orgId },
      data: {
        ...(input.payoutFrequency !== undefined
          ? { payoutFrequency: input.payoutFrequency }
          : {}),
        ...(input.minPayoutAmount !== undefined
          ? { minPayoutAmount: input.minPayoutAmount }
          : {}),
      },
      select: { payoutFrequency: true, minPayoutAmount: true },
    });
    return {
      payoutFrequency: org.payoutFrequency,
      minPayoutAmount: new Prisma.Decimal(org.minPayoutAmount).toString(),
      verification: payoutSimulated() ? 'CODE' : 'PLATFORM',
    };
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  /**
   * Gestion autorisée : ADMIN/OWNER membre de l'orga, ou propriétaire d'un
   * bien de l'orga (les propriétaires ne sont pas forcément membres).
   */
  private async assertCanManageAccounts(
    userId: string,
    orgId: string,
  ): Promise<void> {
    const member = await this.prisma.organizationMember.findUnique({
      where: { userId_organizationId: { userId, organizationId: orgId } },
      select: { role: true, status: true },
    });
    if (
      member &&
      member.status === MemberStatus.ACTIVE &&
      (member.role === OrgMemberRole.ADMIN ||
        member.role === OrgMemberRole.OWNER)
    ) {
      return;
    }
    const owned = await this.prisma.property.findFirst({
      where: {
        organizationId: orgId,
        ownerId: userId,
        organization: { type: OrganizationType.OWNER },
      },
      select: { id: true },
    });
    if (owned) return;
    throw new ForbiddenException({
      code: 'PAYOUT_ACCOUNT_FORBIDDEN',
      message: 'Vous ne pouvez pas gérer ces comptes de reversement.',
    });
  }

  private maskAccount(account: PayoutAccountRelation): string {
    if (account.type === 'MOBILE_MONEY' && account.phone) {
      const p = account.phone;
      return p.length <= 6 ? p : `${p.slice(0, 6)}***${p.slice(-2)}`;
    }
    if (account.accountNumber) {
      const n = account.accountNumber;
      return n.length <= 4 ? `****${n}` : `****${n.slice(-4)}`;
    }
    return '—';
  }

  private toPublic(payout: PayoutWithAccount): PayoutPublic {
    const account = payout.payoutAccount;
    return {
      id: payout.id,
      organizationId: payout.organizationId,
      payoutAccountId: payout.payoutAccountId,
      amount: payout.amount.toString(),
      fee: payout.fee.toString(),
      currency: payout.currency,
      kind: payout.kind,
      status: payout.status,
      providerRef: payout.providerRef,
      failureReason: payout.failureReason,
      createdAt: payout.createdAt.toISOString(),
      paidAt: payout.paidAt?.toISOString() ?? null,
      account: account
        ? {
            id: account.id,
            type: account.type,
            holderName: account.holderName,
            bankName: account.bankName,
            masked: this.maskAccount(account),
            isDefault: account.isDefault,
          }
        : null,
    };
  }

  private toPublicAccount(account: {
    id: string;
    organizationId: string;
    type: string;
    provider: string | null;
    phone: string | null;
    bankName: string | null;
    accountNumber: string | null;
    holderName: string;
    verifiedAt: Date | null;
    isDefault: boolean;
    createdAt: Date;
  }): PayoutAccountPublic {
    return {
      id: account.id,
      organizationId: account.organizationId,
      type: account.type,
      provider: account.provider,
      phone: account.phone,
      bankName: account.bankName,
      accountNumber: account.accountNumber,
      holderName: account.holderName,
      verifiedAt: account.verifiedAt?.toISOString() ?? null,
      isDefault: account.isDefault,
      createdAt: account.createdAt.toISOString(),
    };
  }
}
