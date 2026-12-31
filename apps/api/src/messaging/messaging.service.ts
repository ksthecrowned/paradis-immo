import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Conversation,
  ConversationContext,
  ConversationStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  AgencyAccessService,
  operableMandateFilter,
} from '../mandates/agency-access.service';
import { EventPublisher } from '../events/event.publisher';
import { DOMAIN_EVENTS } from '../events/event.types';

const MESSAGE_MAX_LENGTH = 5000;
/** Suppression par l'auteur sous 5 minutes (spec 10). */
const DELETE_WINDOW_MS = 5 * 60 * 1000;

export interface ConversationAttachment {
  fileKey: string;
  mimeType: string;
  size: number;
  name: string;
}

export interface PublicMessage {
  id: string;
  conversationId: string;
  senderId: string | null;
  /** Qui parle : le client, l'équipe de gestion ou le système. */
  side: 'CLIENT' | 'TEAM' | 'SYSTEM';
  senderName: string | null;
  mine: boolean;
  kind: string;
  /** Texte d'origine : rendu à son auteur seulement s'il a été masqué. */
  body: string | null;
  /** Corps vu par le lecteur : maskedBody quand le numéro est masqué. */
  displayBody: string | null;
  attachments: ConversationAttachment[];
  deletedAt: string | null;
  createdAt: string;
}

export interface PublicConversationSummary {
  id: string;
  contextType: string;
  contextId: string | null;
  propertyId: string | null;
  clientUserId: string;
  organizationId: string | null;
  assignedToId: string | null;
  status: string;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  createdAt: string;
  /** Non-lus du lecteur (et non du client) : vaut des deux côtés. */
  unreadCount: number;
  property: { id: string; title: string; coverUrl: string | null } | null;
  client: { id: string; name: string | null; avatarUrl: string | null };
  /** Agence ou propriétaire en charge, et agent assigné. */
  counterpart: {
    organizationName: string | null;
    assignedName: string | null;
  };
}

export interface PublicConversationDetail extends PublicConversationSummary {
  /** Dernière lecture par l'autre côté, pour l'accusé « Lu ». */
  otherLastReadAt: string | null;
}

const SUMMARY_INCLUDE = {
  organization: { select: { name: true } },
  clientUser: { select: { id: true, name: true, avatarUrl: true } },
} satisfies Prisma.ConversationInclude;

const MESSAGE_INCLUDE = {
  sender: { select: { name: true } },
} satisfies Prisma.MessageInclude;

type MessageRow = Prisma.MessageGetPayload<{
  include: typeof MESSAGE_INCLUDE;
}>;

type ConversationRow = Prisma.ConversationGetPayload<{
  include: typeof SUMMARY_INCLUDE;
}>;

/**
 * Spec 10 — messagerie contextuelle (P1 : flux HTTP, polling au lieu du WS).
 *
 * Unicité : une conversation par (contextType, contextId, clientUserId) —
 * réouvrir le même contexte renvoie l'existant. Côté gestion, la boîte est
 * partagée : les membres de l'org visible par mandat (AgencyAccessService)
 * lisent l'ensemble des conversations de ce bien.
 */
@Injectable()
export class MessagingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly agencyAccess: AgencyAccessService,
    private readonly events: EventPublisher,
  ) {}

  // -------------------------------------------------------------------------
  // Ouverture / listing
  // -------------------------------------------------------------------------

  /** Crée la conversation du contexte ou renvoie celle déjà ouverte. */
  async openConversation(
    clientUserId: string,
    input: { contextType: ConversationContext; contextId?: string },
  ): Promise<PublicConversationSummary> {
    if (input.contextType === ConversationContext.SUPPORT && input.contextId) {
      throw new BadRequestException({
        code: 'SUPPORT_NO_CONTEXT',
        message: 'La conversation Support n’a pas de contexte métier.',
      });
    }

    const propertyId = await this.resolveContextProperty(
      clientUserId,
      input.contextType,
      input.contextId,
    );
    const existing = await this.findExisting(
      clientUserId,
      input.contextType,
      input.contextId,
    );
    if (existing) return this.toSummary(existing, clientUserId);

    let organizationId: string | null = null;
    if (propertyId) {
      const property = await this.prisma.property.findUnique({
        where: { id: propertyId },
        select: {
          organizationId: true,
          mandates: {
            where: operableMandateFilter(),
            select: { organizationId: true },
            take: 1,
          },
        },
      });
      if (!property) {
        throw new NotFoundException({
          code: 'PROPERTY_NOT_FOUND',
          message: 'Bien introuvable.',
        });
      }
      if (
        await this.agencyAccess.canOperateOnProperty(clientUserId, propertyId)
      ) {
        throw new BadRequestException({
          code: 'CANNOT_MESSAGE_SELF',
          message: 'Vous gérez déjà ce bien.',
        });
      }
      // L'agence mandatée répond ; à défaut, l'organisation du bien.
      organizationId =
        property.mandates?.[0]?.organizationId ?? property.organizationId;
    }

    const created = await this.prisma.conversation.create({
      data: {
        contextType: input.contextType,
        contextId: input.contextId,
        propertyId,
        clientUserId,
        organizationId,
        messages: {
          create: {
            kind: 'SYSTEM',
            body:
              input.contextType === ConversationContext.SUPPORT
                ? 'Bienvenue sur le support Paradis Immo — écrivez-nous.'
                : 'Conversation ouverte.',
          },
        },
      },
      include: SUMMARY_INCLUDE,
    });
    return this.toSummary(created, clientUserId);
  }

  private async findExisting(
    clientUserId: string,
    contextType: ConversationContext,
    contextId?: string,
  ): Promise<ConversationRow | null> {
    return this.prisma.conversation.findFirst({
      where: {
        clientUserId,
        contextType,
        // null vs undefined distinct in Prisma: SUPPORT has no contextId.
        ...(contextId ? { contextId } : { contextId: null }),
      },
      include: SUMMARY_INCLUDE,
    });
  }

  /**
   * LEASE / BOOKING / VISIT / MAINTENANCE reference their property transitively;
   * registry of the fields each context model exposes.
   */
  private async resolveContextProperty(
    clientUserId: string,
    contextType: ConversationContext,
    contextId?: string,
  ): Promise<string | null> {
    if (contextType === ConversationContext.SUPPORT) return null;
    if (!contextId?.trim()) {
      throw new BadRequestException({
        code: 'CONTEXT_ID_REQUIRED',
        message: 'Un identifiant de contexte est requis.',
      });
    }

    const notFound = (): never => {
      throw new NotFoundException({
        code: 'CONTEXT_NOT_FOUND',
        message: 'Contexte introuvable.',
      });
    };
    switch (contextType) {
      case ConversationContext.PROPERTY: {
        const property = await this.prisma.property.findUnique({
          where: { id: contextId },
          select: { id: true, status: true },
        });
        // Une annonce jamais publiée ne doit pas pouvoir être sondée.
        if (!property || property.status === 'DRAFT') return notFound();
        return property.id;
      }
      case ConversationContext.LEASE: {
        const lease = await this.prisma.lease.findUnique({
          where: { id: contextId },
          select: {
            propertyId: true,
            tenantId: true,
            coTenants: {
              where: { userId: clientUserId },
              select: { userId: true },
            },
          },
        });
        if (
          !lease ||
          (lease.tenantId !== clientUserId && lease.coTenants.length === 0)
        ) {
          return notFound();
        }
        return lease.propertyId;
      }
      case ConversationContext.BOOKING: {
        const booking = await this.prisma.booking.findUnique({
          where: { id: contextId },
          select: { propertyId: true, userId: true },
        });
        if (!booking || booking.userId !== clientUserId) return notFound();
        return booking.propertyId;
      }
      case ConversationContext.VISIT: {
        const visit = await this.prisma.visitBooking.findUnique({
          where: { id: contextId },
          select: {
            userId: true,
            propertyId: true,
            slot: { select: { propertyId: true } },
          },
        });
        if (!visit || visit.userId !== clientUserId) return notFound();
        return visit.propertyId || visit.slot?.propertyId || notFound();
      }
      case ConversationContext.MAINTENANCE: {
        const ticket = await this.prisma.maintenanceTicket.findUnique({
          where: { id: contextId },
          select: { propertyId: true, reporterId: true },
        });
        if (!ticket || ticket.reporterId !== clientUserId) return notFound();
        return ticket.propertyId;
      }
      case ConversationContext.SALE: {
        const inquiry = await this.prisma.saleInquiry.findUnique({
          where: { id: contextId },
          select: { propertyId: true, userId: true },
        });
        if (!inquiry || inquiry.userId !== clientUserId) return notFound();
        return inquiry.propertyId;
      }
      default:
        return notFound();
    }
  }

  /** Boîte du client : toutes ses conversations, non-lus inclus. */
  async listMine(
    clientUserId: string,
    page = 1,
    pageSize = 20,
  ): Promise<{
    data: PublicConversationSummary[];
    meta: { page: number; pageSize: number; total: number; totalPages: number };
  }> {
    const safePage = Math.max(1, page);
    const safeSize = Math.min(50, Math.max(1, pageSize));
    // Une conversation ouverte sans rien écrire n'encombre pas la boîte.
    const where: Prisma.ConversationWhereInput = {
      clientUserId,
      lastMessageAt: { not: null },
    };
    const [total, rows] = await Promise.all([
      this.prisma.conversation.count({ where }),
      this.prisma.conversation.findMany({
        where,
        orderBy: { lastMessageAt: { sort: 'desc', nulls: 'last' } },
        include: SUMMARY_INCLUDE,
        skip: (safePage - 1) * safeSize,
        take: safeSize,
      }),
    ]);
    const data = await Promise.all(
      rows.map((c) => this.toSummary(c, clientUserId)),
    );
    return {
      data,
      meta: {
        page: safePage,
        pageSize: safeSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / safeSize)),
      },
    };
  }

  /**
   * Boîte partagée gestionnaire : conversations des biens sur lesquels le
   * membre a un droit d'opération (owner / gérant / agent assigné via mandat).
   */
  async listManaged(
    managerUserId: string,
    filters: {
      contextType?: ConversationContext;
      propertyId?: string;
      unreadOnly?: boolean;
    },
    page = 1,
    pageSize = 20,
  ): Promise<{
    data: PublicConversationSummary[];
    meta: { page: number; pageSize: number; total: number; totalPages: number };
  }> {
    const propIds =
      await this.agencyAccess.listOperablePropertyIds(managerUserId);
    if (propIds.length === 0) {
      return {
        data: [],
        meta: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
      };
    }

    const safePage = Math.max(1, page);
    const safeSize = Math.min(50, Math.max(1, pageSize));
    const where: Prisma.ConversationWhereInput = {
      propertyId: { in: propIds },
      ...(filters.contextType ? { contextType: filters.contextType } : {}),
      ...(filters.propertyId ? { propertyId: filters.propertyId } : {}),
      lastMessageAt: { not: null },
      ...(filters.unreadOnly
        ? { id: { in: await this.unreadManagedIds(managerUserId, propIds) } }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.conversation.count({ where }),
      this.prisma.conversation.findMany({
        where,
        orderBy: { lastMessageAt: { sort: 'desc', nulls: 'last' } },
        include: SUMMARY_INCLUDE,
        skip: (safePage - 1) * safeSize,
        take: safeSize,
      }),
    ]);
    const data = await Promise.all(
      rows.map((c) => this.toSummary(c, managerUserId)),
    );
    return {
      data,
      meta: {
        page: safePage,
        pageSize: safeSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / safeSize)),
      },
    };
  }

  async getConversation(
    userId: string,
    conversationId: string,
  ): Promise<PublicConversationDetail> {
    await this.assertCanAccess(userId, conversationId);
    const row = await this.prisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      include: { ...SUMMARY_INCLUDE, reads: true },
    });
    const isClient = row.clientUserId === userId;
    const otherReads = row.reads
      .filter((read) => (read.userId === row.clientUserId) !== isClient)
      .map((read) => read.lastReadAt.getTime());
    return {
      ...(await this.toSummary(row, userId)),
      otherLastReadAt: otherReads.length
        ? new Date(Math.max(...otherReads)).toISOString()
        : null,
    };
  }

  /** Badge de la boîte partagée : messages de clients que je n'ai pas lus. */
  async managedUnreadCount(managerUserId: string): Promise<{ count: number }> {
    const propIds =
      await this.agencyAccess.listOperablePropertyIds(managerUserId);
    if (propIds.length === 0) return { count: 0 };
    const ids = await this.unreadManagedIds(managerUserId, propIds);
    return { count: ids.length };
  }

  /** Conversations dont le dernier message du client n'a pas été lu par moi. */
  private async unreadManagedIds(
    managerUserId: string,
    propertyIds: string[],
  ): Promise<string[]> {
    const rows = await this.prisma.conversation.findMany({
      where: {
        propertyId: { in: propertyIds },
        lastMessageAt: { not: null },
      },
      select: {
        id: true,
        clientUserId: true,
        reads: {
          where: { userId: managerUserId },
          select: { lastReadAt: true },
        },
        messages: {
          where: { kind: { not: 'SYSTEM' }, deletedAt: null },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { senderId: true, createdAt: true },
        },
      },
    });
    return rows
      .filter((row) => {
        const last = row.messages[0];
        const read = row.reads[0]?.lastReadAt;
        return (
          last?.senderId === row.clientUserId &&
          (!read || last.createdAt > read)
        );
      })
      .map((row) => row.id);
  }

  private async toSummary(
    c: ConversationRow,
    readerId: string,
  ): Promise<PublicConversationSummary> {
    const [unreadCount, property, assigned] = await Promise.all([
      this.countUnread(c, readerId),
      c.propertyId
        ? this.prisma.property.findUnique({
            where: { id: c.propertyId },
            select: {
              id: true,
              title: true,
              media: {
                where: { type: 'PHOTO' },
                orderBy: { position: 'asc' },
                take: 1,
                select: { url: true },
              },
            },
          })
        : null,
      c.assignedToId
        ? this.prisma.user.findUnique({
            where: { id: c.assignedToId },
            select: { name: true },
          })
        : null,
    ]);
    return {
      id: c.id,
      contextType: c.contextType,
      contextId: c.contextId,
      propertyId: c.propertyId,
      clientUserId: c.clientUserId,
      organizationId: c.organizationId,
      assignedToId: c.assignedToId,
      status: c.status,
      lastMessageAt: c.lastMessageAt?.toISOString() ?? null,
      lastMessagePreview: c.lastMessagePreview,
      createdAt: c.createdAt.toISOString(),
      unreadCount,
      property: property
        ? {
            id: property.id,
            title: property.title,
            coverUrl: property.media[0]?.url ?? null,
          }
        : null,
      client: c.clientUser,
      counterpart: {
        organizationName: c.organization?.name ?? null,
        assignedName: assigned?.name ?? null,
      },
    };
  }

  /**
   * Messages de l'autre côté reçus depuis la dernière lecture du lecteur.
   * Une réponse de l'équipe vaut lecture pour tous les collègues.
   */
  private async countUnread(
    c: { id: string; clientUserId: string },
    readerId: string,
  ): Promise<number> {
    const isClient = readerId === c.clientUserId;
    const [read, teamReply] = await Promise.all([
      this.prisma.conversationRead.findUnique({
        where: {
          conversationId_userId: { conversationId: c.id, userId: readerId },
        },
        select: { lastReadAt: true },
      }),
      isClient
        ? null
        : this.prisma.message.findFirst({
            where: {
              conversationId: c.id,
              kind: { not: 'SYSTEM' },
              senderId: { not: c.clientUserId },
            },
            orderBy: { createdAt: 'desc' },
            select: { createdAt: true },
          }),
    ]);
    const since = Math.max(
      read?.lastReadAt.getTime() ?? 0,
      teamReply?.createdAt.getTime() ?? 0,
    );
    return this.prisma.message.count({
      where: {
        conversationId: c.id,
        kind: { not: 'SYSTEM' },
        senderId: isClient ? { not: readerId } : c.clientUserId,
        deletedAt: null,
        createdAt: { gt: new Date(since) },
      },
    });
  }

  // -------------------------------------------------------------------------
  // Accès
  // -------------------------------------------------------------------------

  /**
   * Le client (ou l'un de ses rôles dans l'org côté gestion) peut-il lire ?
   * 403 détaillé : ORG gérée mais l'agent ne couvre plus le bien après retrait
   * du mandat.
   */
  private async assertCanAccess(
    userId: string,
    conversationId: string,
  ): Promise<Conversation> {
    const c = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
    });
    if (!c) {
      throw new NotFoundException({
        code: 'CONVERSATION_NOT_FOUND',
        message: 'Conversation introuvable.',
      });
    }
    if (c.clientUserId === userId) return c;

    if (
      c.propertyId &&
      (await this.agencyAccess.canOperateOnProperty(userId, c.propertyId))
    ) {
      return c;
    }

    throw new ForbiddenException({
      code: 'CONVERSATION_FORBIDDEN',
      message: 'Vous ne participez pas à cette conversation.',
    });
  }

  // -------------------------------------------------------------------------
  // Messages
  // -------------------------------------------------------------------------

  async listMessages(
    userId: string,
    conversationId: string,
    query: { before?: string; after?: string; limit?: number },
  ): Promise<{ data: PublicMessage[] }> {
    const conversation = await this.assertCanAccess(userId, conversationId);
    const limit = Math.min(100, Math.max(1, query.limit ?? 50));
    const before = this.parseCursor(query.before);
    const after = this.parseCursor(query.after);
    const where: Prisma.MessageWhereInput = {
      conversationId,
      ...(before || after
        ? {
            createdAt: {
              ...(before ? { lt: before } : {}),
              ...(after ? { gt: after } : {}),
            },
          }
        : {}),
    };
    const rows = await this.prisma.message.findMany({
      where,
      include: MESSAGE_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return {
      data: rows
        .map((m) => this.toPublicMessage(m, userId, conversation.clientUserId))
        .reverse(),
    };
  }

  private parseCursor(value?: string): Date | null {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException({
        code: 'INVALID_CURSOR',
        message: 'Le repère de date est invalide.',
      });
    }
    return date;
  }

  async sendMessage(
    userId: string,
    conversationId: string,
    input: { body?: string; attachments?: ConversationAttachment[] },
  ): Promise<PublicMessage> {
    const c = await this.assertCanAccess(userId, conversationId);
    if (c.status !== ConversationStatus.OPEN) {
      throw new BadRequestException({
        code: 'CONVERSATION_CLOSED',
        message: 'Cette conversation est fermée.',
      });
    }
    const body = input.body?.trim();
    if (!body && !input.attachments?.length) {
      throw new BadRequestException({
        code: 'EMPTY_MESSAGE',
        message: 'Le message doit contenir du texte ou des pièces jointes.',
      });
    }
    if (body && body.length > MESSAGE_MAX_LENGTH) {
      throw new BadRequestException({
        code: 'MESSAGE_TOO_LONG',
        message: `Le message ne doit pas dépasser ${MESSAGE_MAX_LENGTH} caractères.`,
      });
    }
    if (input.attachments && input.attachments.length > 5) {
      throw new BadRequestException({
        code: 'TOO_MANY_ATTACHMENTS',
        message: 'Au plus 5 pièces jointes par message.',
      });
    }

    // Coordonnées masquées sur une annonce tant qu'aucune visite confirmée,
    // candidature ou offre ne lie ce client au bien (spec 10).
    let maskedBody: string | null = null;
    if (body && c.contextType === ConversationContext.PROPERTY) {
      const masked = this.maskContactInfo(body);
      if (
        masked !== body &&
        !(await this.contactsUnlocked(c.clientUserId, c.propertyId))
      ) {
        maskedBody = masked;
      }
    }

    const message = await this.prisma.$transaction(async (tx) => {
      const created = await tx.message.create({
        data: {
          conversationId,
          senderId: userId,
          body: body ?? null,
          maskedBody,
          kind: input.attachments?.length ? 'ATTACHMENT' : 'TEXT',
          attachments: input.attachments?.length
            ? (input.attachments as unknown as Prisma.InputJsonValue)
            : undefined,
        },
      });
      await tx.conversation.update({
        where: { id: conversationId },
        data: {
          lastMessageAt: created.createdAt,
          lastMessagePreview: (maskedBody ?? body ?? 'Pièce jointe').slice(
            0,
            120,
          ),
        },
      });
      // Écrire dans une conversation, c'est aussi l'avoir lue.
      await tx.conversationRead.upsert({
        where: { conversationId_userId: { conversationId, userId } },
        create: {
          conversationId,
          userId,
          lastReadAt: created.createdAt,
          lastReadMessageId: created.id,
        },
        update: {
          lastReadAt: created.createdAt,
          lastReadMessageId: created.id,
        },
      });
      return tx.message.findUniqueOrThrow({
        where: { id: created.id },
        include: MESSAGE_INCLUDE,
      });
    });

    await this.events.emit(DOMAIN_EVENTS.MESSAGE_CREATED, {
      conversationId,
      messageId: message.id,
      senderId: userId,
      clientUserId: c.clientUserId,
      organizationId: c.organizationId,
    });
    return this.toPublicMessage(message, userId, c.clientUserId);
  }

  private async contactsUnlocked(
    clientUserId: string,
    propertyId: string | null,
  ): Promise<boolean> {
    if (!propertyId) return false;
    const [visit, application, offer] = await Promise.all([
      this.prisma.visitBooking.findFirst({
        where: {
          userId: clientUserId,
          status: { in: ['CONFIRMED', 'COMPLETED'] },
          OR: [{ propertyId }, { slot: { propertyId } }],
        },
        select: { id: true },
      }),
      this.prisma.rentalApplication.findFirst({
        where: { applicantId: clientUserId, propertyId },
        select: { id: true },
      }),
      this.prisma.saleOffer.findFirst({
        where: { buyerId: clientUserId, propertyId },
        select: { id: true },
      }),
    ]);
    return Boolean(visit ?? application ?? offer);
  }

  /**
   * Numéros congolais (06 123 45 67, +242…) et e-mails. Un prix comme
   * « 45 000 000 » ou une date ne commence pas ainsi et reste lisible.
   */
  private maskContactInfo(body: string): string {
    const masked = body
      .replace(
        /(?<!\d)(?:(?:\+|00)\d(?:[\s().-]*\d){7,13}|242(?:[\s().-]*\d){9}|0(?:[\s().-]*\d){8})(?!\d)/g,
        (m) => m.replace(/\d/g, '•'),
      )
      .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '•••@•••');
    return masked === body ? body : `« coordonnées masquées » ${masked}`;
  }

  /** Suppression par l'auteur sous 5 minutes — tombstone. */
  async deleteMessage(userId: string, messageId: string): Promise<void> {
    const m = await this.prisma.message.findUnique({
      where: { id: messageId },
    });
    if (!m) {
      throw new NotFoundException({
        code: 'MESSAGE_NOT_FOUND',
        message: 'Message introuvable.',
      });
    }
    if (m.senderId !== userId) {
      throw new ForbiddenException({
        code: 'MESSAGE_FORBIDDEN',
        message: 'Seul l’auteur peut supprimer son message.',
      });
    }
    if (Date.now() - m.createdAt.getTime() > DELETE_WINDOW_MS) {
      throw new BadRequestException({
        code: 'DELETE_WINDOW_EXPIRED',
        message: 'La suppression n’est possible que dans les 5 minutes.',
      });
    }
    await this.prisma.message.update({
      where: { id: messageId },
      data: {
        deletedAt: new Date(),
        body: null,
        maskedBody: null,
        attachments: Prisma.JsonNull,
      },
    });
    // L'aperçu de la liste ne doit pas garder le texte supprimé.
    const last = await this.prisma.message.findFirst({
      where: { conversationId: m.conversationId, kind: { not: 'SYSTEM' } },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    if (last?.id === messageId) {
      await this.prisma.conversation.update({
        where: { id: m.conversationId },
        data: { lastMessagePreview: 'Message supprimé' },
      });
    }
  }

  /** Marque de lecture du client — l'agent assigné notifie « lu ». */
  async markRead(
    userId: string,
    conversationId: string,
    messageId?: string,
  ): Promise<{ ok: true }> {
    await this.assertCanAccess(userId, conversationId);
    await this.prisma.conversationRead.upsert({
      where: {
        conversationId_userId: { conversationId, userId },
      },
      create: {
        conversationId,
        userId,
        lastReadAt: new Date(),
        lastReadMessageId: messageId,
      },
      update: {
        lastReadAt: new Date(),
        ...(messageId ? { lastReadMessageId: messageId } : {}),
      },
    });
    return { ok: true };
  }

  async badgeUnreadCount(userId: string): Promise<{ count: number }> {
    const reads = await this.prisma.conversationRead.findMany({
      where: { userId },
      select: {
        conversationId: true,
        lastReadMessageId: true,
        lastReadAt: true,
      },
    });
    const readMap = new Map(reads.map((r) => [r.conversationId, r.lastReadAt]));
    const convs = await this.prisma.conversation.findMany({
      where: { clientUserId: userId },
      include: {
        messages: {
          where: {
            senderId: { not: userId },
            kind: { not: 'SYSTEM' },
            deletedAt: null,
          },
          select: { createdAt: true },
        },
      },
    });
    let count = 0;
    for (const c of convs) {
      const lastRead = readMap.get(c.id);
      count += c.messages.filter(
        (m) => !lastRead || m.createdAt.getTime() > lastRead.getTime(),
      ).length;
    }
    return { count };
  }

  // -------------------------------------------------------------------------

  private toPublicMessage(
    m: MessageRow,
    readerId: string,
    clientUserId: string,
  ): PublicMessage {
    const mine = m.senderId === readerId;
    const attachments = Array.isArray(m.attachments)
      ? (m.attachments as unknown as ConversationAttachment[])
      : [];
    return {
      id: m.id,
      conversationId: m.conversationId,
      senderId: m.senderId,
      side:
        m.kind === 'SYSTEM'
          ? 'SYSTEM'
          : m.senderId === clientUserId
            ? 'CLIENT'
            : 'TEAM',
      senderName: m.sender?.name ?? null,
      mine,
      kind: m.kind,
      // Un texte masqué ne part jamais en clair vers le destinataire.
      body: mine || !m.maskedBody ? m.body : null,
      displayBody:
        m.deletedAt !== null ? 'Message supprimé' : (m.maskedBody ?? m.body),
      attachments: m.deletedAt !== null ? [] : attachments,
      deletedAt: m.deletedAt?.toISOString() ?? null,
      createdAt: m.createdAt.toISOString(),
    };
  }
}
