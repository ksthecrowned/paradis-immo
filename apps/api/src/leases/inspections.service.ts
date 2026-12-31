import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  Inspection,
  InspectionType,
  ItemCondition,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AgencyAccessService } from '../mandates/agency-access.service';
import { R2Service } from '../media/r2.service';
import { MAX_PHOTO_BYTES } from '../media/media.service';
import { NotificationsService } from '../notifications/notifications.service';
import { propertyManagerIds } from '../notifications/property-managers';

/**
 * Spec 15 B1 (spec 04) — états des lieux d'entrée et de sortie.
 *
 * Règles clés :
 * - un seul EDL par (bail, type) — `@@unique([leaseId, type])` ;
 * - seul le gestionnaire crée et remplit l'EDL ; il signe d'abord, puis le
 *   locataire. Corriger après sa propre signature la retire, pour que
 *   personne ne signe un texte différent de celui qu'il a lu ;
 * - une fois signé par le locataire, l'EDL est immuable
 *   (409 `INSPECTION_SIGNED`) ;
 * - le locataire peut ajouter des réserves jusqu'à `reservesUntil` (J+10
 *   après signature gestionnaire par défaut) ;
 * - `compare` compare entrée/sortie : les éléments dégradés en sortie
 *   (condition strictement pire qu'en entrée) deviennent des écarts.
 */
type RoomPayload = {
  name: string;
  items: Array<{
    label: string;
    condition: ItemCondition;
    comment?: string;
    photoKeys?: string[];
  }>;
};

export interface UpdateInspectionPayload {
  generalComment?: string;
  meters?: { water?: string; electricity?: string };
  keys?: Array<{ label: string; count: number }>;
  rooms?: RoomPayload[];
}

export interface InspectionPublic {
  id: string;
  leaseId: string;
  type: InspectionType;
  performedById: string;
  performedAt: string;
  meters: { water?: string; electricity?: string } | null;
  keys: Array<{ label: string; count: number }> | null;
  generalComment: string | null;
  managerSignedAt: string | null;
  tenantSignedAt: string | null;
  reservesUntil: string | null;
  rooms: Array<{
    id: string;
    name: string;
    position: number;
    items: Array<{
      id: string;
      label: string;
      condition: ItemCondition;
      comment: string | null;
      photoKeys: string[];
      /** Liens signés, de courte durée. */
      photoUrls: string[];
    }>;
  }>;
  reserves: Array<{
    id: string;
    authorId: string;
    text: string;
    photoKeys: string[];
    photoUrls: string[];
    createdAt: string;
  }>;
}

const RESERVES_WINDOW_DAYS = 10;

@Injectable()
export class InspectionsService {
  private readonly logger = new Logger(InspectionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly agencyAccess: AgencyAccessService,
    private readonly r2: R2Service,
    private readonly notifications: NotificationsService,
  ) {}

  /** États des lieux d'un bail, entrée puis sortie. */
  async listForLease(
    userId: string,
    leaseId: string,
  ): Promise<InspectionPublic[]> {
    const lease = await this.prisma.lease.findUnique({
      where: { id: leaseId },
      select: { id: true, propertyId: true, tenantId: true },
    });
    if (!lease) throw this.leaseNotFound();
    const manager = await this.assertCanRead(userId, lease);
    const rows = await this.prisma.inspection.findMany({
      where: {
        leaseId,
        // Le brouillon du gestionnaire n'est montré qu'une fois signé.
        ...(manager ? {} : { managerSignedAt: { not: null } }),
      },
      include: { rooms: { include: { items: true } }, reserves: true },
      orderBy: { type: 'asc' },
    });
    return Promise.all(rows.map((row) => this.toPublic(row)));
  }

  /** Photo privée d'un EDL ; la clé rendue se place dans `photoKeys`. */
  async uploadPhoto(
    userId: string,
    inspectionId: string,
    file: { buffer: Buffer; originalname: string; mimetype: string },
  ): Promise<{ key: string; url: string }> {
    const inspection = await this.requireInspection(inspectionId);
    await this.assertCanRead(userId, inspection.lease);
    if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.mimetype)) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_CONTENT_TYPE',
        message: 'Ajoutez une photo (JPEG, PNG, WebP ou HEIC).',
      });
    }
    if (file.buffer.length > MAX_PHOTO_BYTES) {
      throw new BadRequestException({
        code: 'FILE_TOO_LARGE',
        message: 'La photo ne doit pas dépasser 15 Mo.',
      });
    }
    const { key } = await this.r2.uploadPrivateLeaseFile({
      leaseId: inspection.leaseId,
      filename: file.originalname || 'photo.jpg',
      contentType: file.mimetype,
      body: file.buffer,
    });
    return { key, url: await this.r2.createPresignedDownload(key) };
  }

  async create(
    userId: string,
    leaseId: string,
    type: InspectionType,
  ): Promise<InspectionPublic> {
    const lease = await this.prisma.lease.findUnique({
      where: { id: leaseId },
      select: { id: true, propertyId: true, tenantId: true, status: true },
    });
    if (!lease) throw this.leaseNotFound();
    await this.agencyAccess.assertCanOperateOnProperty(
      userId,
      lease.propertyId,
    );
    const existing = await this.prisma.inspection.findUnique({
      where: { leaseId_type: { leaseId, type } },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException({
        code: 'INSPECTION_ALREADY_EXISTS',
        message: 'Cet état des lieux existe déjà pour ce bail.',
      });
    }
    if (
      lease.status === 'DRAFT' ||
      lease.status === 'CANCELLED' ||
      (type === InspectionType.CHECK_OUT &&
        lease.status === 'PENDING_SIGNATURE')
    ) {
      throw new ConflictException({
        code: 'LEASE_NOT_ELIGIBLE',
        message: 'Le bail doit être signé avant de faire cet état des lieux.',
      });
    }

    // La sortie reprend la structure de l'entrée (spec 04, US 16) : il ne
    // reste qu'à relever ce qui a changé.
    const checkIn =
      type === InspectionType.CHECK_OUT
        ? await this.prisma.inspection.findUnique({
            where: { leaseId_type: { leaseId, type: InspectionType.CHECK_IN } },
            include: { rooms: { include: { items: true } } },
          })
        : null;

    const created = await this.prisma.inspection.create({
      data: {
        leaseId,
        type,
        performedById: userId,
        performedAt: new Date(),
        ...(checkIn?.keys ? { keys: checkIn.keys } : {}),
        rooms: {
          create: (checkIn?.rooms ?? []).map((room) => ({
            name: room.name,
            position: room.position,
            items: {
              create: room.items.map((item) => ({
                label: item.label,
                condition: item.condition,
                photoKeys: [],
              })),
            },
          })),
        },
      },
      include: { rooms: { include: { items: true } }, reserves: true },
    });
    return this.toPublic(created);
  }

  /** Brouillon : remplace rooms/items + compteurs + clés. 409 si signé. */
  async update(
    userId: string,
    inspectionId: string,
    payload: UpdateInspectionPayload,
  ): Promise<InspectionPublic> {
    const inspection = await this.requireInspection(inspectionId);
    await this.agencyAccess.assertCanOperateOnProperty(
      userId,
      inspection.lease.propertyId,
    );
    if (inspection.tenantSignedAt) {
      throw new ConflictException({
        code: 'INSPECTION_SIGNED',
        message: 'Le locataire a signé : cet état des lieux est définitif.',
      });
    }
    this.assertPhotoKeys(
      inspection.leaseId,
      (payload.rooms ?? []).flatMap((room) =>
        room.items.flatMap((item) => item.photoKeys ?? []),
      ),
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      // Le locataire a pu signer entre la lecture et l'écriture.
      const locked = await tx.inspection.updateMany({
        where: { id: inspectionId, tenantSignedAt: null },
        // Le texte change : la signature du gestionnaire ne vaut plus.
        data: { managerSignedAt: null, reservesUntil: null },
      });
      if (locked.count === 0) {
        throw new ConflictException({
          code: 'INSPECTION_SIGNED',
          message: 'Le locataire a signé : cet état des lieux est définitif.',
        });
      }
      if (payload.rooms) {
        // Remplacement complet des pièces (brouillon) — cascade.
        await tx.inspectionRoom.deleteMany({
          where: { inspectionId },
        });
        for (const [index, room] of payload.rooms.entries()) {
          await tx.inspectionRoom.create({
            data: {
              inspectionId,
              name: room.name,
              position: index,
              items: {
                create: room.items.map((item) => ({
                  label: item.label,
                  condition: item.condition,
                  comment: item.comment ?? null,
                  photoKeys: item.photoKeys ?? [],
                })),
              },
            },
          });
        }
      }
      return tx.inspection.update({
        where: { id: inspectionId },
        data: {
          ...(payload.generalComment !== undefined
            ? { generalComment: payload.generalComment }
            : {}),
          ...(payload.meters ? { meters: payload.meters } : {}),
          ...(payload.keys ? { keys: payload.keys } : {}),
        },
        include: { rooms: { include: { items: true } }, reserves: true },
      });
    });
    return this.toPublic(updated);
  }

  /** Signature d'une partie. Le locataire et le gestionnaire signent. */
  async sign(
    userId: string,
    inspectionId: string,
    asTenant: boolean,
  ): Promise<InspectionPublic> {
    const inspection = await this.requireInspection(inspectionId);
    const { lease } = inspection;
    const now = new Date();
    if (asTenant) {
      if (!(await this.isTenant(userId, lease))) {
        throw new ForbiddenException({
          code: 'NOT_LEASE_TENANT',
          message: 'Seul le locataire peut signer en tant que locataire.',
        });
      }
      if (inspection.tenantSignedAt) return this.getOnePublic(inspectionId);
      const signed = await this.prisma.inspection.updateMany({
        where: {
          id: inspectionId,
          tenantSignedAt: null,
          managerSignedAt: { not: null },
        },
        data: { tenantSignedAt: now },
      });
      if (signed.count === 0) {
        throw new ConflictException({
          code: 'MANAGER_SIGNATURE_REQUIRED',
          message: 'L’agence doit signer l’état des lieux avant vous.',
        });
      }
      await this.notifyManagers(lease, 'INSPECTION_SIGNED', inspectionId);
      return this.getOnePublic(inspectionId);
    }

    await this.agencyAccess.assertCanOperateOnProperty(
      userId,
      lease.propertyId,
    );
    if (inspection.managerSignedAt) return this.getOnePublic(inspectionId);
    const items = await this.prisma.inspectionItem.count({
      where: { room: { inspectionId } },
    });
    if (items === 0) {
      throw new BadRequestException({
        code: 'INSPECTION_EMPTY',
        message: 'Ajoutez au moins une pièce et un élément avant de signer.',
      });
    }
    await this.prisma.inspection.update({
      where: { id: inspectionId },
      data: {
        managerSignedAt: now,
        reservesUntil: new Date(
          now.getTime() + RESERVES_WINDOW_DAYS * 86_400_000,
        ),
      },
    });
    if (lease.tenantId) {
      await this.notify(
        [lease.tenantId],
        'INSPECTION_TO_SIGN',
        lease.id,
        inspectionId,
      );
    }
    return this.getOnePublic(inspectionId);
  }

  async addReserve(
    userId: string,
    inspectionId: string,
    text: string,
    photoKeys: string[],
  ): Promise<InspectionPublic> {
    const inspection = await this.requireInspection(inspectionId);
    const manager = await this.assertCanRead(userId, inspection.lease);
    this.assertPhotoKeys(inspection.leaseId, photoKeys);
    if (!inspection.reservesUntil) {
      throw new ConflictException({
        code: 'RESERVES_NOT_OPEN',
        message: 'Les réserves s’ouvrent après la signature de l’agence.',
      });
    }
    if (Date.now() > inspection.reservesUntil.getTime()) {
      throw new ConflictException({
        code: 'RESERVES_EXPIRED',
        message: 'Le délai de 10 jours pour ajouter une réserve est passé.',
      });
    }
    await this.prisma.inspectionReserve.create({
      data: { inspectionId, authorId: userId, text: text.trim(), photoKeys },
    });
    if (!manager) {
      await this.notifyManagers(
        inspection.lease,
        'INSPECTION_RESERVE_ADDED',
        inspectionId,
      );
    }
    return this.getOnePublic(inspectionId);
  }

  /**
   * Comparatif entrée/sortie : items avec condition de sortie strictement
   * pire (GOOD<NEW…) → écarts proposés comme retenues de caution.
   */
  async compare(
    userId: string,
    leaseId: string,
  ): Promise<{
    tally: Array<{
      roomName: string;
      label: string;
      conditionIn: ItemCondition;
      conditionOut: ItemCondition;
      commentOut: string | null;
    }>;
    total: number;
  }> {
    const lease = await this.prisma.lease.findUnique({
      where: { id: leaseId },
      select: { id: true, propertyId: true, tenantId: true },
    });
    if (!lease) throw this.leaseNotFound();
    await this.assertCanRead(userId, lease);
    const conditionLadder = [
      ItemCondition.NEW,
      ItemCondition.GOOD,
      ItemCondition.WORN,
      ItemCondition.DAMAGED,
      ItemCondition.MISSING,
    ];
    const rank = (c: ItemCondition): number => conditionLadder.indexOf(c);

    const [cin, cout] = await Promise.all([
      this.prisma.inspection.findUnique({
        where: { leaseId_type: { leaseId, type: InspectionType.CHECK_IN } },
        include: { rooms: { include: { items: true } } },
      }),
      this.prisma.inspection.findUnique({
        where: { leaseId_type: { leaseId, type: InspectionType.CHECK_OUT } },
        include: { rooms: { include: { items: true } } },
      }),
    ]);
    if (!cin?.managerSignedAt || !cout?.managerSignedAt) {
      throw new ConflictException({
        code: 'BOTH_INSPECTIONS_REQUIRED',
        message:
          'Il faut un état des lieux d’entrée et un de sortie pour comparer.',
      });
    }
    const tally: Array<{
      roomName: string;
      label: string;
      conditionIn: ItemCondition;
      conditionOut: ItemCondition;
      commentOut: string | null;
    }> = [];
    for (const room of cout.rooms) {
      const inRoom = cin.rooms.find(
        (r) => r.name.toLowerCase() === room.name.toLowerCase(),
      );
      if (!inRoom) continue;
      for (const item of room.items) {
        const inItem = inRoom.items.find(
          (i) => i.label.toLowerCase() === item.label.toLowerCase(),
        );
        if (!inItem) continue;
        if (rank(item.condition) > rank(inItem.condition)) {
          tally.push({
            roomName: room.name,
            label: item.label,
            conditionIn: inItem.condition,
            conditionOut: item.condition,
            commentOut: item.comment,
          });
        }
      }
    }
    return { tally, total: tally.length };
  }

  async getOne(
    userId: string,
    inspectionId: string,
  ): Promise<InspectionPublic> {
    const inspection = await this.requireInspection(inspectionId);
    const manager = await this.assertCanRead(userId, inspection.lease);
    if (!manager && !inspection.managerSignedAt) {
      throw new NotFoundException({
        code: 'INSPECTION_NOT_FOUND',
        message: 'Cet état des lieux n’est pas encore prêt.',
      });
    }
    return this.getOnePublic(inspectionId);
  }

  // -------------------------------------------------------------------------
  // Accès, notifications, photos
  // -------------------------------------------------------------------------

  private async requireInspection(id: string) {
    const inspection = await this.prisma.inspection.findUnique({
      where: { id },
      include: {
        lease: { select: { id: true, propertyId: true, tenantId: true } },
      },
    });
    if (!inspection) {
      throw new NotFoundException({
        code: 'INSPECTION_NOT_FOUND',
        message: 'Cet état des lieux n’existe pas.',
      });
    }
    return inspection;
  }

  private leaseNotFound(): NotFoundException {
    return new NotFoundException({
      code: 'LEASE_NOT_FOUND',
      message: 'Ce bail n’existe pas.',
    });
  }

  private async isTenant(
    userId: string,
    lease: { id: string; tenantId: string | null },
  ): Promise<boolean> {
    if (lease.tenantId === userId) return true;
    const coTenant = await this.prisma.leaseTenant.findUnique({
      where: { leaseId_userId: { leaseId: lease.id, userId } },
      select: { userId: true },
    });
    return coTenant !== null;
  }

  /** Vrai pour un gestionnaire, faux pour un locataire, 403 sinon. */
  private async assertCanRead(
    userId: string,
    lease: { id: string; propertyId: string; tenantId: string | null },
  ): Promise<boolean> {
    if (await this.isTenant(userId, lease)) return false;
    await this.agencyAccess.assertCanOperateOnProperty(
      userId,
      lease.propertyId,
    );
    return true;
  }

  /** Une clé d'un autre bail donnerait accès à ses fichiers privés. */
  private assertPhotoKeys(leaseId: string, keys: string[]): void {
    const prefix = `lease-documents/${leaseId}/`;
    if (keys.some((key) => !key.startsWith(prefix) || key.includes('..'))) {
      throw new BadRequestException({
        code: 'INVALID_PHOTO_KEY',
        message: 'Une des photos n’appartient pas à ce bail.',
      });
    }
  }

  private async notifyManagers(
    lease: { id: string; propertyId: string },
    type: string,
    inspectionId: string,
  ): Promise<void> {
    const ids = await propertyManagerIds(this.prisma, lease.propertyId);
    await this.notify(ids, type, lease.id, inspectionId);
  }

  private async notify(
    userIds: string[],
    type: string,
    leaseId: string,
    inspectionId: string,
  ): Promise<void> {
    for (const userId of userIds) {
      try {
        await this.notifications.send({
          userId,
          type,
          payload: { leaseId, inspectionId },
        });
      } catch (err) {
        // La signature est enregistrée : un message perdu ne l'annule pas.
        this.logger.warn(
          `${type} non envoyé : ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }

  private async signedUrls(keys: string[]): Promise<string[]> {
    try {
      return await Promise.all(
        keys.map((key) => this.r2.createPresignedDownload(key)),
      );
    } catch (err) {
      this.logger.warn(
        `Photos d'EDL illisibles : ${err instanceof Error ? err.message : String(err)}`,
      );
      return [];
    }
  }

  private async getOnePublic(inspectionId: string): Promise<InspectionPublic> {
    const row = await this.prisma.inspection.findUnique({
      where: { id: inspectionId },
      include: { rooms: { include: { items: true } }, reserves: true },
    });
    if (!row) {
      throw new NotFoundException({
        code: 'INSPECTION_NOT_FOUND',
        message: 'Cet état des lieux n’existe pas.',
      });
    }
    return this.toPublic(row);
  }

  private async toPublic(
    row: Inspection & {
      rooms: Array<
        Prisma.InspectionRoomGetPayload<{ include: { items: true } }>
      >;
      reserves: Array<{
        id: string;
        authorId: string;
        text: string;
        photoKeys: string[];
        createdAt: Date;
      }>;
    },
  ): Promise<InspectionPublic> {
    const urls = new Map<string, string[]>();
    for (const source of [
      ...row.rooms.flatMap((room) => room.items),
      ...row.reserves,
    ]) {
      if (source.photoKeys.length > 0) {
        urls.set(source.id, await this.signedUrls(source.photoKeys));
      }
    }
    return {
      id: row.id,
      leaseId: row.leaseId,
      type: row.type,
      performedById: row.performedById,
      performedAt: row.performedAt.toISOString(),
      meters: (row.meters as { water?: string; electricity?: string }) ?? null,
      keys: (row.keys as Array<{ label: string; count: number }>) ?? null,
      generalComment: row.generalComment,
      managerSignedAt: row.managerSignedAt?.toISOString() ?? null,
      tenantSignedAt: row.tenantSignedAt?.toISOString() ?? null,
      reservesUntil: row.reservesUntil?.toISOString() ?? null,
      rooms: row.rooms
        .sort((a, b) => a.position - b.position)
        .map((room) => ({
          id: room.id,
          name: room.name,
          position: room.position,
          items: room.items.map((item) => ({
            id: item.id,
            label: item.label,
            condition: item.condition,
            comment: item.comment,
            photoKeys: item.photoKeys,
            photoUrls: urls.get(item.id) ?? [],
          })),
        })),
      reserves: row.reserves.map((r) => ({
        id: r.id,
        authorId: r.authorId,
        text: r.text,
        photoKeys: r.photoKeys,
        photoUrls: urls.get(r.id) ?? [],
        createdAt: r.createdAt.toISOString(),
      })),
    };
  }
}
