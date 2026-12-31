import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ListingStatus,
  MemberStatus,
  OrgMemberRole,
  Prisma,
  SaleOfferStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EventPublisher } from '../events/event.publisher';
import { DOMAIN_EVENTS } from '../events/event.types';

/**
 * Spec 08 P1 — offres et contre-offres d'achat.
 *
 * Cycle de vie : SUBMITTED → FORWARDED (au propriétaire, si mandat) →
 * ACCEPTED | REJECTED | COUNTERED (une contre-offre crée une nouvelle offre
 * liée via parentOfferId). Une seule offre ACCEPTED par bien : l'acceptation
 * met le listingStatus du bien à UNDER_OFFER et rejette automatiquement les
 * autres offres ouvertes.
 */
export const OPEN_OFFER_STATUSES: SaleOfferStatus[] = [
  SaleOfferStatus.SUBMITTED,
  SaleOfferStatus.FORWARDED,
];

export interface CreateOfferInput {
  userId: string;
  offerId?: string; // parent (contre-offre)
  price: number | string;
  financing: 'CASH' | 'INSTALLMENTS' | 'BANK_LOAN';
  depositAmount?: number | string;
  installmentsCount?: number;
  conditions?: string;
  validDays?: number;
  note?: string;
}

export interface PublicSaleOffer {
  id: string;
  propertyId: string;
  inquiryId: string | null;
  buyerId: string;
  parentOfferId: string | null;
  authorSide: string;
  price: string;
  currency: string;
  financing: string;
  depositAmount: string | null;
  installmentsCount: number | null;
  conditions: string | null;
  validUntil: string;
  status: SaleOfferStatus;
  approvalId: string | null;
  decidedById: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  createdAt: string;
  propertyTitle: string | null;
  buyerName: string | null;
  /** Le lecteur peut-il répondre (accepter, refuser, contre-proposer) ? */
  canDecide: boolean;
  /** Le lecteur est-il du côté qui a fait cette proposition ? */
  mine: boolean;
  /** L'agence doit laisser le propriétaire décider (prix sous son minimum). */
  ownerDecisionRequired: boolean;
}

const OFFER_INCLUDE = {
  property: { select: { title: true } },
  buyer: { select: { name: true } },
} satisfies Prisma.SaleOfferInclude;

type OfferRow = Prisma.SaleOfferGetPayload<{ include: typeof OFFER_INCLUDE }>;

const DEFAULT_VALID_DAYS = 7;

@Injectable()
export class SaleOffersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventPublisher,
  ) {}

  // ------------------------------------------------------------------
  // Création (acheteur) et contre-offre (les deux côtés)
  // ------------------------------------------------------------------

  async createForProperty(
    propertyId: string,
    buyerId: string,
    input: Omit<CreateOfferInput, 'userId' | 'offerId'>,
  ): Promise<PublicSaleOffer> {
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
      select: {
        id: true,
        mode: true,
        status: true,
        listingStatus: true,
        currency: true,
      },
    });
    if (!property || property.status === 'DRAFT') {
      throw new NotFoundException({
        code: 'PROPERTY_NOT_FOUND',
        message: 'Property does not exist',
      });
    }
    if (property.mode !== 'SALE') {
      throw new BadRequestException({
        code: 'PROPERTY_NOT_FOR_SALE',
        message: 'Les offres ne concernent que les biens en vente',
      });
    }
    if (property.listingStatus === ListingStatus.SOLD) {
      throw new BadRequestException({
        code: 'PROPERTY_SOLD',
        message: 'Ce bien est déjà vendu',
      });
    }

    if (await this.canManageSale(buyerId, propertyId)) {
      throw new BadRequestException({
        code: 'CANNOT_OFFER_OWN_PROPERTY',
        message: 'Vous gérez déjà la vente de ce bien.',
      });
    }
    const pending = await this.prisma.saleOffer.findFirst({
      where: {
        propertyId,
        buyerId,
        OR: [
          {
            status: { in: OPEN_OFFER_STATUSES },
            validUntil: { gt: new Date() },
          },
          { status: SaleOfferStatus.ACCEPTED },
        ],
      },
      select: { id: true },
    });
    if (pending) {
      throw new ConflictException({
        code: 'OFFER_ALREADY_OPEN',
        message: 'Vous avez déjà une offre en cours sur ce bien.',
        offerId: pending.id,
      });
    }
    this.assertAmounts(input);

    // Le bien doit être rattache à une demande ouverte de cet acheteur (ou non) —
    // spec : inquiryId optionnel ; on le résout si une demande ouverte existe.
    const openInquiry = await this.prisma.saleInquiry.findFirst({
      where: {
        propertyId,
        userId: buyerId,
        status: { in: ['NEW', 'CONTACTED', 'VISIT_SCHEDULED'] },
      },
      select: { id: true },
    });

    const created = await this.prisma.saleOffer.create({
      data: {
        propertyId,
        buyerId,
        inquiryId: openInquiry?.id ?? null,
        authorSide: 'BUYER',
        price: new Prisma.Decimal(input.price),
        currency: property.currency,
        financing: input.financing,
        ...(input.depositAmount !== undefined && input.depositAmount !== null
          ? { depositAmount: new Prisma.Decimal(input.depositAmount) }
          : {}),
        ...(input.installmentsCount
          ? { installmentsCount: input.installmentsCount }
          : {}),
        ...(input.conditions ? { conditions: input.conditions } : {}),
        validUntil: new Date(
          Date.now() + (input.validDays ?? DEFAULT_VALID_DAYS) * 86_400_000,
        ),
        status: SaleOfferStatus.SUBMITTED,
      },
    });

    // Spec 08 — l'agent assigné (ou le gérant) et le propriétaire sont notifiés.
    await this.events.emit(DOMAIN_EVENTS.SALE_OFFER_SUBMITTED, {
      offerId: created.id,
      propertyId,
      buyerId,
      price: created.price.toString(),
    });
    return this.read(created.id, buyerId);
  }

  /** Contre-offre : nouvelle offre liée, l'offre d'origine passe COUNTERED. */
  async counter(
    offerId: string,
    userId: string,
    input: Omit<CreateOfferInput, 'userId' | 'offerId'>,
  ): Promise<PublicSaleOffer> {
    const parent = await this.prisma.saleOffer.findUnique({
      where: { id: offerId },
    });
    if (!parent) {
      throw new NotFoundException({
        code: 'OFFER_NOT_FOUND',
        message: "L'offre n'existe pas",
      });
    }
    if (
      parent.status !== SaleOfferStatus.SUBMITTED &&
      parent.status !== SaleOfferStatus.FORWARDED
    ) {
      throw new BadRequestException({
        code: 'OFFER_NOT_COUNTERABLE',
        message: 'Seule une offre ouverte peut recevoir une contre-offre',
      });
    }
    if (parent.validUntil.getTime() < Date.now()) {
      throw new BadRequestException({
        code: 'OFFER_EXPIRED',
        message: "L'offre a expiré",
      });
    }

    // Qui contre ? L'acheteur de l'offre, ou le côté vente (owner / agent
    // autorisé). authorSide reflète l'auteur de la contre-offre.
    const isBuyer = parent.buyerId === userId;
    if (!isBuyer) {
      const canSell = await this.canManageSale(userId, parent.propertyId);
      if (!canSell) {
        throw new ForbiddenException({
          code: 'OFFER_NOT_ALLOWED',
          message: 'Seuls l’acheteur et le côté vente peuvent contre-proposer',
        });
      }
    }
    const authorSide = isBuyer ? 'BUYER' : 'SELLER';
    // On répond à l'autre côté, jamais à sa propre proposition.
    this.assertOtherSide(parent.authorSide, authorSide);
    this.assertAmounts(input);
    if (
      !isBuyer &&
      (await this.ownerMustDecide(userId, parent.propertyId, input.price))
    ) {
      throw this.ownerDecisionRequired();
    }

    const counterOffer = await this.prisma.$transaction(async (tx) => {
      // La condition sur le statut évite deux réponses simultanées.
      const answered = await tx.saleOffer.updateMany({
        where: { id: parent.id, status: { in: OPEN_OFFER_STATUSES } },
        data: { status: SaleOfferStatus.COUNTERED },
      });
      if (answered.count === 0) throw this.alreadyAnswered();
      return tx.saleOffer.create({
        data: {
          propertyId: parent.propertyId,
          buyerId: parent.buyerId,
          inquiryId: parent.inquiryId,
          parentOfferId: parent.id,
          authorSide,
          price: new Prisma.Decimal(input.price),
          currency: parent.currency,
          financing: input.financing,
          ...(input.depositAmount !== undefined && input.depositAmount !== null
            ? { depositAmount: new Prisma.Decimal(input.depositAmount) }
            : {}),
          ...(input.installmentsCount
            ? { installmentsCount: input.installmentsCount }
            : {}),
          ...(input.conditions ? { conditions: input.conditions } : {}),
          ...(input.note ? { conditions: input.note } : {}),
          validUntil: new Date(
            Date.now() + (input.validDays ?? DEFAULT_VALID_DAYS) * 86_400_000,
          ),
          status: SaleOfferStatus.SUBMITTED,
        },
      });
    });

    await this.events.emit(DOMAIN_EVENTS.SALE_OFFER_SUBMITTED, {
      offerId: counterOffer.id,
      propertyId: counterOffer.propertyId,
      buyerId: counterOffer.buyerId,
      price: counterOffer.price.toString(),
    });
    return this.read(counterOffer.id, userId);
  }

  // ------------------------------------------------------------------
  // Transmission au propriétaire (agent, si mandat)
  // ------------------------------------------------------------------

  async forward(offerId: string, userId: string): Promise<PublicSaleOffer> {
    const offer = await this.prisma.saleOffer.findUnique({
      where: { id: offerId },
    });
    if (!offer) {
      throw new NotFoundException({
        code: 'OFFER_NOT_FOUND',
        message: "L'offre n'existe pas",
      });
    }
    if (offer.status !== SaleOfferStatus.SUBMITTED) {
      throw new BadRequestException({
        code: 'OFFER_NOT_FORWARDABLE',
        message: 'Seule une offre SUBMITTED peut être transmise',
      });
    }
    const canManage = await this.canManageSale(userId, offer.propertyId);
    if (!canManage) {
      throw new ForbiddenException({
        code: 'OFFER_NOT_ALLOWED',
        message: "Gestion du bien requise pour transmettre l'offre",
      });
    }

    if (offer.authorSide !== 'BUYER') {
      throw new BadRequestException({
        code: 'OFFER_NOT_FORWARDABLE',
        message: 'Seule une offre de l’acheteur peut être transmise.',
      });
    }
    // Le propriétaire est prévenu et répond directement sur l'offre.
    const updated = await this.prisma.saleOffer.update({
      where: { id: offer.id },
      data: { status: SaleOfferStatus.FORWARDED },
    });

    await this.events.emit(DOMAIN_EVENTS.SALE_OFFER_FORWARDED, {
      offerId: updated.id,
      propertyId: updated.propertyId,
      buyerId: updated.buyerId,
      price: updated.price.toString(),
    });
    return this.read(updated.id, userId);
  }

  // ------------------------------------------------------------------
  // Décisions : accept / reject / withdraw
  // ------------------------------------------------------------------

  async accept(offerId: string, userId: string): Promise<PublicSaleOffer> {
    const offer = await this.prisma.saleOffer.findUnique({
      where: { id: offerId },
    });
    if (!offer) {
      throw new NotFoundException({
        code: 'OFFER_NOT_FOUND',
        message: "L'offre n'existe pas",
      });
    }
    if (
      offer.status !== SaleOfferStatus.SUBMITTED &&
      offer.status !== SaleOfferStatus.FORWARDED
    ) {
      throw new BadRequestException({
        code: 'OFFER_NOT_DECIDABLE',
        message: "L'offre n'est plus décidable",
      });
    }
    if (offer.validUntil.getTime() < Date.now()) {
      await this.prisma.saleOffer.update({
        where: { id: offer.id },
        data: { status: SaleOfferStatus.EXPIRED },
      });
      throw new BadRequestException({
        code: 'OFFER_EXPIRED',
        message: "L'offre a expiré",
      });
    }

    await this.assertCanDecide(offer, userId);
    if (
      offer.authorSide === 'BUYER' &&
      (await this.ownerMustDecide(userId, offer.propertyId, offer.price))
    ) {
      throw this.ownerDecisionRequired();
    }

    const now = new Date();
    const accepted = await this.prisma.$transaction(async (tx) => {
      // Une seule offre ACCEPTED par bien : les autres offres ouvertes
      // passent REJECTED (avec message). Décision atomique pour éviter
      // deux acceptations simultanées.
      const competing = await tx.saleOffer.findFirst({
        where: {
          propertyId: offer.propertyId,
          status: SaleOfferStatus.ACCEPTED,
          id: { not: offer.id },
        },
        select: { id: true },
      });
      if (competing) {
        throw new BadRequestException({
          code: 'PROPERTY_ALREADY_UNDER_OFFER',
          message: 'Une autre offre est déjà acceptée sur ce bien',
        });
      }
      const answered = await tx.saleOffer.updateMany({
        where: { id: offer.id, status: { in: OPEN_OFFER_STATUSES } },
        data: {
          status: SaleOfferStatus.ACCEPTED,
          decidedById: userId,
          decidedAt: now,
        },
      });
      if (answered.count === 0) throw this.alreadyAnswered();
      // Les autres offres ouvertes du bien sont rejetées automatiquement.
      await tx.saleOffer.updateMany({
        where: {
          propertyId: offer.propertyId,
          status: { in: OPEN_OFFER_STATUSES },
          id: { not: offer.id },
        },
        data: {
          status: SaleOfferStatus.REJECTED,
          decidedById: userId,
          decidedAt: now,
          decisionNote: 'Offre concurrente acceptée sur le bien',
        },
      });
      // Spec 08 : une offre ACCEPTED met le bien UNDER_OFFER.
      await tx.property.update({
        where: { id: offer.propertyId },
        data: { listingStatus: ListingStatus.UNDER_OFFER },
      });
      return offer;
    });

    await this.events.emit(DOMAIN_EVENTS.SALE_OFFER_DECIDED, {
      offerId: accepted.id,
      propertyId: accepted.propertyId,
      buyerId: accepted.buyerId,
      price: accepted.price.toString(),
      decision: 'ACCEPTED',
    });
    return this.read(accepted.id, userId);
  }

  /** Génère un compromis DRAFT pré-rempli à partir de l'offre acceptée. */
  async draftAgreement(
    offerId: string,
    userId: string,
  ): Promise<{
    saleAgreementId: string;
    price: string;
    depositAmount: string | null;
    installmentsCount: number | null;
  }> {
    const offer = await this.prisma.saleOffer.findUnique({
      where: { id: offerId },
    });
    if (!offer) {
      throw new NotFoundException({
        code: 'OFFER_NOT_FOUND',
        message: "L'offre n'existe pas",
      });
    }
    if (offer.status !== SaleOfferStatus.ACCEPTED) {
      throw new BadRequestException({
        code: 'OFFER_NOT_ACCEPTED',
        message: 'Seule une offre acceptée génère un compromis',
      });
    }
    const canManage = await this.canManageSale(userId, offer.propertyId);
    if (!canManage) {
      throw new ForbiddenException({
        code: 'OFFER_NOT_ALLOWED',
        message: 'Gestion du bien requise pour générer le compromis',
      });
    }
    const existing = await this.prisma.saleAgreement.findFirst({
      where: {
        propertyId: offer.propertyId,
        buyerId: offer.buyerId,
        status: { not: 'CANCELLED' },
      },
      select: { id: true },
    });
    if (existing) {
      throw new BadRequestException({
        code: 'AGREEMENT_ALREADY_EXISTS',
        message: 'Un compromis existe déjà pour ce couple bien/acheteur',
      });
    }

    const property = await this.prisma.property.findUnique({
      where: { id: offer.propertyId },
      select: { organizationId: true, currency: true },
    });
    if (!property) {
      throw new NotFoundException({
        code: 'PROPERTY_NOT_FOUND',
        message: 'Property does not exist',
      });
    }

    const agreement = await this.prisma.saleAgreement.create({
      data: {
        propertyId: offer.propertyId,
        buyerId: offer.buyerId,
        organizationId: property.organizationId,
        saleInquiryId: offer.inquiryId,
        agreedPrice: offer.price,
        currency: offer.currency,
        status: 'DRAFT',
        installments:
          (offer.installmentsCount ?? 1) > 1 || offer.depositAmount
            ? {
                create: this.draftInstallments(
                  offer.price.toString(),
                  offer.depositAmount?.toString() ?? null,
                  offer.installmentsCount ?? 1,
                  offer.currency,
                ),
              }
            : {},
      },
      select: { id: true },
    });
    return {
      saleAgreementId: agreement.id,
      price: offer.price.toString(),
      depositAmount: offer.depositAmount?.toString() ?? null,
      installmentsCount: offer.installmentsCount ?? null,
    };
  }

  async reject(
    offerId: string,
    userId: string,
    note?: string,
  ): Promise<PublicSaleOffer> {
    const offer = await this.prisma.saleOffer.findUnique({
      where: { id: offerId },
    });
    if (!offer) {
      throw new NotFoundException({
        code: 'OFFER_NOT_FOUND',
        message: "L'offre n'existe pas",
      });
    }
    if (
      offer.status !== SaleOfferStatus.SUBMITTED &&
      offer.status !== SaleOfferStatus.FORWARDED
    ) {
      throw new BadRequestException({
        code: 'OFFER_NOT_DECIDABLE',
        message: "L'offre n'est plus décidable",
      });
    }
    await this.assertCanDecide(offer, userId);
    const updated = await this.prisma.saleOffer.update({
      where: { id: offer.id },
      data: {
        status: SaleOfferStatus.REJECTED,
        decidedById: userId,
        decidedAt: new Date(),
        ...(note ? { decisionNote: note } : {}),
      },
    });
    await this.events.emit(DOMAIN_EVENTS.SALE_OFFER_DECIDED, {
      offerId: updated.id,
      propertyId: updated.propertyId,
      buyerId: updated.buyerId,
      price: updated.price.toString(),
      decision: 'REJECTED',
    });
    return this.read(updated.id, userId);
  }

  async withdraw(offerId: string, userId: string): Promise<PublicSaleOffer> {
    const offer = await this.prisma.saleOffer.findUnique({
      where: { id: offerId },
    });
    if (!offer) {
      throw new NotFoundException({
        code: 'OFFER_NOT_FOUND',
        message: "L'offre n'existe pas",
      });
    }
    const isBuyer = offer.buyerId === userId;
    const isSeller =
      !isBuyer && (await this.canManageSale(userId, offer.propertyId));
    const allowed =
      offer.status === SaleOfferStatus.ACCEPTED
        ? isBuyer || isSeller
        : offer.authorSide === 'BUYER'
          ? isBuyer
          : isSeller;
    if (!allowed) {
      throw new ForbiddenException({
        code: 'OFFER_NOT_ALLOWED',
        message: 'Seul son auteur peut retirer une offre.',
      });
    }
    if (offer.status === SaleOfferStatus.ACCEPTED) {
      return this.renounce(offer, userId);
    }
    if (
      offer.status !== SaleOfferStatus.SUBMITTED &&
      offer.status !== SaleOfferStatus.FORWARDED
    ) {
      throw new BadRequestException({
        code: 'OFFER_NOT_WITHDRAWABLE',
        message: "L'offre n'est plus retirable",
      });
    }
    const updated = await this.prisma.saleOffer.update({
      where: { id: offer.id },
      data: {
        status: SaleOfferStatus.WITHDRAWN,
        decidedById: userId,
        decidedAt: new Date(),
      },
    });
    return this.read(updated.id, userId);
  }

  /** Renoncer à un accord tant qu'aucun compromis n'est en cours. */
  private async renounce(
    offer: { id: string; propertyId: string; buyerId: string },
    userId: string,
  ): Promise<PublicSaleOffer> {
    await this.prisma.$transaction(async (tx) => {
      const agreement = await tx.saleAgreement.findFirst({
        where: {
          propertyId: offer.propertyId,
          buyerId: offer.buyerId,
          status: { not: 'CANCELLED' },
        },
        select: { id: true },
      });
      if (agreement) {
        throw new ConflictException({
          code: 'AGREEMENT_IN_PROGRESS',
          message:
            'Un compromis est en cours : l’annulation se fait dans le dossier de vente.',
        });
      }
      const renounced = await tx.saleOffer.updateMany({
        where: { id: offer.id, status: SaleOfferStatus.ACCEPTED },
        data: {
          status: SaleOfferStatus.WITHDRAWN,
          decidedById: userId,
          decidedAt: new Date(),
        },
      });
      if (renounced.count === 0) throw this.alreadyAnswered();
      await tx.property.updateMany({
        where: {
          id: offer.propertyId,
          listingStatus: ListingStatus.UNDER_OFFER,
        },
        data: { listingStatus: ListingStatus.AVAILABLE },
      });
    });
    return this.read(offer.id, userId);
  }

  // ------------------------------------------------------------------
  // Lecture
  // ------------------------------------------------------------------

  async listForProperty(
    propertyId: string,
    userId: string,
  ): Promise<PublicSaleOffer[]> {
    const canManage = await this.canManageSale(userId, propertyId);
    const rows = await this.prisma.saleOffer.findMany({
      where: canManage ? { propertyId } : { propertyId, buyerId: userId },
      include: OFFER_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return Promise.all(rows.map((r) => this.toPublic(r, userId, canManage)));
  }

  async listMine(buyerId: string): Promise<PublicSaleOffer[]> {
    const rows = await this.prisma.saleOffer.findMany({
      where: { buyerId },
      include: OFFER_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return Promise.all(rows.map((r) => this.toPublic(r, buyerId, false)));
  }

  /** Offres des biens dont l'utilisateur gère la vente, dernières d'abord. */
  async listManaged(userId: string): Promise<PublicSaleOffer[]> {
    const rows = await this.prisma.saleOffer.findMany({
      where: { property: this.managedSaleFilter(userId) },
      include: OFFER_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return Promise.all(rows.map((r) => this.toPublic(r, userId, true)));
  }

  /** Toute la négociation d'un acheteur sur le bien de cette offre. */
  async thread(offerId: string, userId: string): Promise<PublicSaleOffer[]> {
    const offer = await this.getOne(offerId, userId);
    const canManage = await this.canManageSale(userId, offer.propertyId);
    const rows = await this.prisma.saleOffer.findMany({
      where: { propertyId: offer.propertyId, buyerId: offer.buyerId },
      include: OFFER_INCLUDE,
      orderBy: { createdAt: 'asc' },
    });
    return Promise.all(rows.map((r) => this.toPublic(r, userId, canManage)));
  }

  async getOne(offerId: string, userId: string): Promise<PublicSaleOffer> {
    const offer = await this.prisma.saleOffer.findUnique({
      where: { id: offerId },
      include: OFFER_INCLUDE,
    });
    if (!offer) {
      throw new NotFoundException({
        code: 'OFFER_NOT_FOUND',
        message: "L'offre n'existe pas",
      });
    }
    const canManage = await this.canManageSale(userId, offer.propertyId);
    if (offer.buyerId !== userId && !canManage) {
      throw new NotFoundException({
        code: 'OFFER_NOT_FOUND',
        message: "L'offre n'existe pas",
      });
    }
    return this.toPublic(offer, userId, canManage);
  }

  // ------------------------------------------------------------------
  // Helpers
  // ------------------------------------------------------------------

  /**
   * Périmètre côté vente : propriétaire, ou (spec 08) mandat actif avec
   * scope SALE porté par l'agence (gérant ADMIN de l'org ou agent assigné)
   * — l'agent d'un mandat sans scope SALE n'a pas le droit. S'y ajoutent les
   * gérants de l'organisation du bien (mirror agency-access).
   */
  private managedSaleFilter(userId: string): Prisma.PropertyWhereInput {
    const active = { userId, status: MemberStatus.ACTIVE };
    return {
      OR: [
        { ownerId: userId },
        {
          mandates: {
            some: {
              status: 'ACTIVE',
              scopes: { has: 'SALE' },
              OR: [
                {
                  assignedAgentId: userId,
                  organization: {
                    members: { some: { ...active, role: OrgMemberRole.AGENT } },
                  },
                },
                {
                  organization: {
                    members: { some: { ...active, role: OrgMemberRole.ADMIN } },
                  },
                },
              ],
            },
          },
        },
        {
          organization: {
            members: {
              some: {
                ...active,
                role: { in: [OrgMemberRole.ADMIN, OrgMemberRole.OWNER] },
              },
            },
          },
        },
      ],
    };
  }

  private async canManageSale(
    userId: string,
    propertyId: string,
  ): Promise<boolean> {
    const property = await this.prisma.property.findFirst({
      where: { id: propertyId, ...this.managedSaleFilter(userId) },
      select: { id: true },
    });
    return property !== null;
  }

  /**
   * Sous mandat, l'agence n'engage seule que les prix au moins égaux au
   * minimum fixé avec le propriétaire. Sans minimum, elle lui transmet.
   */
  private async ownerMustDecide(
    userId: string,
    propertyId: string,
    price: number | string | Prisma.Decimal,
  ): Promise<boolean> {
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
      select: {
        ownerId: true,
        mandates: {
          where: { status: 'ACTIVE' },
          select: { minSalePrice: true },
          take: 1,
        },
      },
    });
    const mandate = property?.mandates[0];
    if (!mandate || property.ownerId === null || property.ownerId === userId) {
      return false;
    }
    return (
      mandate.minSalePrice === null ||
      new Prisma.Decimal(price).lessThan(mandate.minSalePrice)
    );
  }

  /** Seul le côté qui n'a pas fait la proposition peut y répondre. */
  private async assertCanDecide(
    offer: { authorSide: string; buyerId: string; propertyId: string },
    userId: string,
  ): Promise<void> {
    const allowed =
      offer.authorSide === 'SELLER'
        ? offer.buyerId === userId
        : offer.buyerId !== userId &&
          (await this.canManageSale(userId, offer.propertyId));
    if (!allowed) {
      throw new ForbiddenException({
        code: 'OFFER_NOT_ALLOWED',
        message: 'La réponse à cette offre revient à l’autre partie.',
      });
    }
  }

  private assertOtherSide(author: string, answering: string): void {
    if (author === answering) {
      throw new ForbiddenException({
        code: 'OFFER_NOT_ALLOWED',
        message: 'La réponse à cette offre revient à l’autre partie.',
      });
    }
  }

  private assertAmounts(input: {
    price: number | string;
    depositAmount?: number | string;
  }): void {
    if (
      input.depositAmount !== undefined &&
      Number(input.depositAmount) > Number(input.price)
    ) {
      throw new BadRequestException({
        code: 'DEPOSIT_TOO_HIGH',
        message: 'L’acompte ne peut pas dépasser le prix proposé.',
      });
    }
  }

  private ownerDecisionRequired(): ForbiddenException {
    return new ForbiddenException({
      code: 'OWNER_DECISION_REQUIRED',
      message:
        'Ce prix demande l’accord du propriétaire. Transmettez-lui l’offre.',
    });
  }

  private alreadyAnswered(): ConflictException {
    return new ConflictException({
      code: 'OFFER_ALREADY_ANSWERED',
      message: 'Cette offre vient de recevoir une réponse.',
    });
  }

  private draftInstallments(
    price: string,
    deposit: string | null,
    count: number,
    currency: string,
  ): Array<{
    label: string;
    dueDate: Date;
    amount: Prisma.Decimal;
    currency: string;
    position: number;
  }> {
    const total = Math.round(Number(price));
    const depositAmount = deposit ? Math.round(Number(deposit)) : 0;
    const remaining = total - depositAmount;
    const each = Math.floor(remaining / count);
    const amounts = Array.from({ length: count }, (_, i) =>
      // La dernière échéance absorbe l'arrondi : la somme fait le prix exact.
      i === count - 1 ? remaining - each * (count - 1) : each,
    );
    const lines = [
      ...(depositAmount > 0
        ? [{ label: 'Acompte', amount: depositAmount }]
        : []),
      ...amounts.map((amount, i) => ({
        label: count === 1 ? 'Solde' : `Échéance ${i + 1}`,
        amount,
      })),
    ].filter((line) => line.amount > 0);
    const now = Date.now();
    return lines.map((line, position) => ({
      label: line.label,
      dueDate: new Date(now + (position + 1) * 30 * 86_400_000),
      amount: new Prisma.Decimal(line.amount),
      currency,
      position,
    }));
  }

  private async read(id: string, userId: string): Promise<PublicSaleOffer> {
    const row = await this.prisma.saleOffer.findUniqueOrThrow({
      where: { id },
      include: OFFER_INCLUDE,
    });
    return this.toPublic(
      row,
      userId,
      await this.canManageSale(userId, row.propertyId),
    );
  }

  private async toPublic(
    o: OfferRow,
    readerId: string,
    canManage: boolean,
  ): Promise<PublicSaleOffer> {
    const open = OPEN_OFFER_STATUSES.includes(o.status);
    const expired = open && o.validUntil.getTime() < Date.now();
    const isBuyer = o.buyerId === readerId;
    const mine = o.authorSide === 'BUYER' ? isBuyer : canManage && !isBuyer;
    const canDecide =
      open &&
      !expired &&
      (o.authorSide === 'SELLER' ? isBuyer : canManage && !isBuyer);
    return {
      id: o.id,
      propertyId: o.propertyId,
      inquiryId: o.inquiryId,
      buyerId: o.buyerId,
      parentOfferId: o.parentOfferId,
      authorSide: o.authorSide,
      price: o.price.toString(),
      currency: o.currency,
      financing: o.financing,
      depositAmount: o.depositAmount?.toString() ?? null,
      installmentsCount: o.installmentsCount,
      conditions: o.conditions,
      validUntil: o.validUntil.toISOString(),
      // Une offre ouverte dont la date est passée n'attend plus de réponse.
      status: expired ? SaleOfferStatus.EXPIRED : o.status,
      approvalId: o.approvalId,
      decidedById: o.decidedById,
      decidedAt: o.decidedAt?.toISOString() ?? null,
      decisionNote: o.decisionNote,
      createdAt: o.createdAt.toISOString(),
      propertyTitle: o.property.title,
      buyerName: o.buyer.name,
      canDecide,
      mine,
      ownerDecisionRequired:
        canDecide && o.authorSide === 'BUYER'
          ? await this.ownerMustDecide(readerId, o.propertyId, o.price)
          : false,
    };
  }
}
