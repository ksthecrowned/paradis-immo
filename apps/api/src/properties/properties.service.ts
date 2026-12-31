import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ListingStatus,
  MandateDocumentReviewStatus,
  MandateInitiator,
  MandateStatus,
  MemberStatus,
  OrgMemberRole,
  OrganizationType,
  Prisma,
  Property,
  PropertyMode,
  PropertyStatus,
  PropertyType,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EventPublisher } from '../events/event.publisher';
import { DOMAIN_EVENTS } from '../events/event.types';
import {
  CreatePropertyDto,
  UpdatePropertyDto,
} from './dto/create-property.dto';
import { FilterPropertiesDto } from './dto/filter-properties.dto';
import { OrganizationsService } from '../organizations/organizations.service';
import { AgencyAccessService } from '../mandates/agency-access.service';
import { UsersService } from '../users/users.service';
import { mapBoundsWhere } from './map-bounds';
import {
  assertListingStatusForMode,
  coerceListingStatusForWrite,
  isListingStatusValue,
  resolvePublicListing,
  type ListingStatusValue,
} from './listing-status';
import { filterMapViews } from './map-views.util';

const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

function assertShortStayFields(input: {
  mode: string;
  minNights?: number | null;
  maxNights?: number | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
}): {
  minNights: number | null;
  maxNights: number | null;
  checkInTime: string | null;
  checkOutTime: string | null;
} {
  if (input.mode !== 'RENT_SHORT') {
    return {
      minNights: null,
      maxNights: null,
      checkInTime: null,
      checkOutTime: null,
    };
  }
  if (
    input.minNights == null ||
    !Number.isInteger(input.minNights) ||
    input.minNights < 1
  ) {
    throw new BadRequestException({
      code: 'MIN_NIGHTS_REQUIRED',
      message: 'minNights (≥ 1) is required for RENT_SHORT',
    });
  }
  if (
    input.maxNights != null &&
    (!Number.isInteger(input.maxNights) || input.maxNights < input.minNights)
  ) {
    throw new BadRequestException({
      code: 'INVALID_MAX_NIGHTS',
      message: 'maxNights must be ≥ minNights',
    });
  }
  for (const [key, value] of [
    ['checkInTime', input.checkInTime],
    ['checkOutTime', input.checkOutTime],
  ] as const) {
    if (value != null && !HH_MM.test(value)) {
      throw new BadRequestException({
        code: 'INVALID_CHECK_TIME',
        message: `${key} must be HH:mm`,
      });
    }
  }
  return {
    minNights: input.minNights,
    maxNights: input.maxNights ?? null,
    checkInTime: input.checkInTime ?? null,
    checkOutTime: input.checkOutTime ?? null,
  };
}

export interface PublicProperty {
  id: string;
  title: string;
  description: string;
  type: string;
  mode: string;
  status: string;
  price: number;
  currency: string;
  priceUnit: string;
  address: string;
  lat: number | null;
  lng: number | null;
  bedrooms: number | null;
  minNights: number | null;
  maxNights: number | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  bathrooms: number | null;
  surface: number | null;
  visitEnabled: boolean;
  visitType: string | null;
  visitPrice: number | null;
  visitDuration: number | null;
  depositMonths: number | null;
  agencyFeeAmount: number | null;
  features: string[];
  listingStatus: ListingStatusValue;
  availableFrom: string | null;
  isFeatured: boolean;
  floor: string | null;
  yearBuilt: number | null;
  condition: string | null;
  lotSize: number | null;
  parkingSpaces: number | null;
  orientation: string | null;
  landTitle: string | null;
  mapViews: string[];
  media: Array<{ id: string; url: string; type: string; position: number }>;
  quartier: {
    id: string;
    name: string;
    arrondissement: {
      id: string;
      name: string;
      city: { id: string; name: string };
    };
  };
  organization: { id: string; name: string; type: string };
  ownerOrg: { id: string; name: string; type: string };
  agent: { id: string; name: string; phone: string | null } | null;
  ownerId: string | null;
  favoriteCount: number;
  viewCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedProperties {
  data: PublicProperty[];
  meta: { total: number; limit: number; offset: number; unmapped?: number };
}

@Injectable()
export class PropertiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orgs: OrganizationsService,
    private readonly events: EventPublisher,
    private readonly agencyAccess: AgencyAccessService,
    private readonly users: UsersService,
  ) {}

  // ------------------------------------------------------------------
  // Create
  // ------------------------------------------------------------------

  async create(
    userId: string,
    dto: CreatePropertyDto,
  ): Promise<PublicProperty> {
    // Ensure quartier exists in target country (catches obvious mistakes early)
    const quartier = await this.prisma.quartier.findUnique({
      where: { id: dto.quartierId },
      include: { arrondissement: { include: { city: true } } },
    });
    if (!quartier) {
      throw new NotFoundException({
        code: 'QUARTIER_NOT_FOUND',
        message: 'Quartier does not exist',
      });
    }
    if (quartier.arrondissement.city.countryId !== dto.countryId) {
      throw new BadRequestException({
        code: 'QUARTIER_COUNTRY_MISMATCH',
        message: 'Quartier does not belong to the given country',
      });
    }

    // Validate listingStatus against mode (same rules as update).
    const coercedListingStatus = coerceListingStatusForWrite(
      dto.mode,
      dto.listingStatus,
    );
    assertListingStatusForMode(dto.mode, coercedListingStatus);
    const shortStayFields = assertShortStayFields(dto);

    const onBehalf = await this.resolveOnBehalfOwner(userId, dto);
    const effectiveOwnerId = onBehalf ? onBehalf.ownerId : userId;

    // Self-create / linked owner → personal OWNER org.
    // External CRM contact (no User) → listing lives on the agency org.
    let organizationId: string;
    if (onBehalf && !effectiveOwnerId) {
      organizationId = onBehalf.agencyOrganizationId;
    } else {
      const ownerOrg = await this.orgs.ensureOwnerOrg(
        effectiveOwnerId!,
        dto.countryId,
      );
      organizationId = ownerOrg.id;
    }

    const created = await this.prisma.property.create({
      data: {
        title: dto.title,
        description: dto.description,
        type: dto.type,
        mode: dto.mode,
        price: new Prisma.Decimal(dto.price),
        currency: dto.currency,
        priceUnit: dto.priceUnit,
        quartierId: dto.quartierId,
        address: dto.address,
        lat: dto.lat ?? null,
        lng: dto.lng ?? null,
        countryId: dto.countryId,
        ownerId: effectiveOwnerId,
        agencyClientId: onBehalf?.agencyClientId ?? null,
        organizationId,
        bedrooms: dto.bedrooms ?? null,
        ...shortStayFields,
        bathrooms: dto.bathrooms ?? null,
        surface: dto.surface ?? null,
        floor: dto.floor ?? null,
        yearBuilt: dto.yearBuilt ?? null,
        condition: dto.condition ?? null,
        lotSize: dto.lotSize ?? null,
        parkingSpaces: dto.parkingSpaces ?? null,
        orientation: dto.orientation ?? null,
        landTitle: dto.landTitle ?? null,
        features: (dto.features ?? null) as unknown as Prisma.InputJsonValue,
        mapViews: (dto.mapViews ?? null) as unknown as Prisma.InputJsonValue,
        listingStatus: coercedListingStatus,
        availableFrom: dto.availableFrom ? new Date(dto.availableFrom) : null,
        // Featured listings are admin-only (PATCH /admin/properties/:id/featured).
        isFeatured: false,
        visitEnabled: dto.visitEnabled ?? false,
        visitType: dto.visitType ?? null,
        visitPrice:
          dto.visitPrice !== undefined
            ? new Prisma.Decimal(dto.visitPrice)
            : null,
        visitDuration: dto.visitDuration ?? null,
        depositMonths: dto.depositMonths ?? null,
        agencyFeeAmount:
          dto.agencyFeeAmount !== undefined
            ? new Prisma.Decimal(dto.agencyFeeAmount)
            : null,
      },
      include: this.publicInclude(),
    });

    if (onBehalf) {
      // ADR-0001: external (no account) → PROPOSED + PENDING for paper doc review.
      // Owner has account → ACTIVE immediately (agent acts with owner's delegation).
      const isExternal = !onBehalf.ownerId;
      const mandate = await this.prisma.mandate.create({
        data: {
          propertyId: created.id,
          organizationId: onBehalf.agencyOrganizationId,
          status: isExternal ? MandateStatus.PROPOSED : MandateStatus.ACTIVE,
          initiator: MandateInitiator.AGENCY,
          assignedAgentId: onBehalf.assignedAgentId,
          proposedById: userId,
          ...(isExternal
            ? { documentReviewStatus: MandateDocumentReviewStatus.PENDING }
            : {}),
        },
      });
      await this.events.emit(DOMAIN_EVENTS.MANDATE_PROPOSED, {
        mandateId: mandate.id,
        propertyId: mandate.propertyId,
        organizationId: mandate.organizationId,
      });
    }

    return this.toPublic(created);
  }

  // ------------------------------------------------------------------
  // Read one / list
  // ------------------------------------------------------------------

  async getOne(id: string): Promise<PublicProperty> {
    const property = await this.prisma.property.findUnique({
      where: { id },
      include: this.publicInclude(),
    });
    if (!property) {
      throw new NotFoundException({
        code: 'PROPERTY_NOT_FOUND',
        message: 'Property does not exist',
      });
    }
    return this.toPublic(property);
  }

  async list(filter: FilterPropertiesDto): Promise<PaginatedProperties> {
    const limit = filter.limit ?? 20;
    const offset = filter.offset ?? 0;
    const query = filter.q?.trim();
    const types = filter.types
      ?.split(',')
      .map((value) => value.trim())
      .filter((value): value is PropertyType =>
        Object.values(PropertyType).includes(value as PropertyType),
      );
    const quartierLocationWhere: Prisma.QuartierWhereInput = {
      ...(filter.arrondissementId
        ? { arrondissementId: filter.arrondissementId }
        : {}),
      ...(filter.cityId || filter.cityName
        ? {
            arrondissement: {
              city: {
                ...(filter.cityId ? { id: filter.cityId } : {}),
                ...(filter.cityName
                  ? {
                      name: {
                        equals: filter.cityName,
                        mode: 'insensitive' as const,
                      },
                    }
                  : {}),
              },
            },
          }
        : {}),
    };

    const baseWhere: Prisma.PropertyWhereInput = {
      ...(query
        ? {
            OR: [
              { title: { contains: query, mode: 'insensitive' } },
              { description: { contains: query, mode: 'insensitive' } },
              { address: { contains: query, mode: 'insensitive' } },
              { quartier: { name: { contains: query, mode: 'insensitive' } } },
              {
                quartier: {
                  arrondissement: {
                    city: { name: { contains: query, mode: 'insensitive' } },
                  },
                },
              },
            ],
          }
        : {}),
      ...(filter.mode ? { mode: filter.mode } : {}),
      ...(filter.status ? { status: filter.status } : {}),
      // Spec 04: a property under an active long-term lease leaves the
      // marketplace (activated lease flips it to OCCUPIED).
      // Spec 13: a SOLD or UNDER_OFFER listing leaves the marketplace too
      // (spec 08: complete()/offer-acceptance flips the listingStatus);
      // UNDER_OFFER stays visible per spec 13 visibilité publique, so only
      // OCCUPIED and SOLD are excluded.
      ...(filter.mode === PropertyMode.RENT_LONG || !filter.mode
        ? {
            listingStatus: {
              notIn:
                filter.availableOnly === 'true'
                  ? [
                      ListingStatus.OCCUPIED,
                      ListingStatus.SOLD,
                      ListingStatus.UNDER_OFFER,
                    ]
                  : [ListingStatus.OCCUPIED, ListingStatus.SOLD],
            },
          }
        : filter.mode === PropertyMode.SALE
          ? {
              listingStatus: {
                notIn:
                  filter.availableOnly === 'true'
                    ? [ListingStatus.SOLD, ListingStatus.UNDER_OFFER]
                    : [ListingStatus.SOLD],
              },
            }
          : filter.availableOnly === 'true'
            ? {
                listingStatus: {
                  notIn: [
                    ListingStatus.SOLD,
                    ListingStatus.UNDER_OFFER,
                    ListingStatus.OCCUPIED,
                  ],
                },
              }
            : {}),
      ...(filter.quartierId ? { quartierId: filter.quartierId } : {}),
      ...(Object.keys(quartierLocationWhere).length > 0
        ? { quartier: quartierLocationWhere }
        : {}),
      ...(filter.countryCode
        ? { country: { code: filter.countryCode.toUpperCase() } }
        : {}),
      ...(filter.organizationId
        ? { organizationId: filter.organizationId }
        : {}),
      ...(filter.minPrice !== undefined || filter.maxPrice !== undefined
        ? {
            price: {
              ...(filter.minPrice !== undefined
                ? { gte: new Prisma.Decimal(filter.minPrice) }
                : {}),
              ...(filter.maxPrice !== undefined
                ? { lte: new Prisma.Decimal(filter.maxPrice) }
                : {}),
            },
          }
        : {}),
      // Spec 15 B4 — filtres complets (spec 13 P1).
      ...(filter.type
        ? { type: filter.type }
        : types?.length
          ? { type: { in: types } }
          : {}),
      ...(filter.minBedrooms !== undefined
        ? { bedrooms: { gte: filter.minBedrooms } }
        : {}),
      ...(filter.minBathrooms !== undefined
        ? { bathrooms: { gte: filter.minBathrooms } }
        : {}),
      ...(filter.minSurface !== undefined
        ? { surface: { gte: filter.minSurface } }
        : {}),
      ...(filter.minYearBuilt !== undefined || filter.maxYearBuilt !== undefined
        ? {
            yearBuilt: {
              ...(filter.minYearBuilt !== undefined
                ? { gte: filter.minYearBuilt }
                : {}),
              ...(filter.maxYearBuilt !== undefined
                ? { lte: filter.maxYearBuilt }
                : {}),
            },
          }
        : {}),
      ...(filter.furnished !== undefined && filter.furnished !== ''
        ? {
            furnished: filter.furnished === 'true',
          }
        : {}),
      ...(filter.features
        ? {
            features: {
              // JSON array descriptif : tous les éléments requis (AND).
              contains: String(filter.features)
                .split(',')
                .map((f) => f.trim())
                .filter(Boolean),
            } as Prisma.PropertyWhereInput['features'],
          }
        : {}),
    };
    const boundsWhere = mapBoundsWhere(filter);
    const where: Prisma.PropertyWhereInput = { ...baseWhere, ...boundsWhere };
    const hasMapBounds =
      filter.minLat !== undefined ||
      filter.maxLat !== undefined ||
      filter.minLng !== undefined ||
      filter.maxLng !== undefined;

    // Tri (13 P1) : défaut createdAt desc.
    const sort = filter.sort;
    const orderBy: Prisma.PropertyOrderByWithRelationInput[] =
      sort === 'price_asc'
        ? [{ price: 'asc' }]
        : sort === 'price_desc'
          ? [{ price: 'desc' }]
          : sort === 'surface'
            ? [{ surface: 'desc' }]
            : [{ createdAt: 'desc' }];

    const [rows, total, unmapped] = await Promise.all([
      this.prisma.property.findMany({
        where,
        include: this.publicInclude(),
        orderBy: [...orderBy, { id: 'asc' }],
        take: limit,
        skip: offset,
      }),
      this.prisma.property.count({ where }),
      hasMapBounds
        ? this.prisma.property.count({
            where: {
              AND: [baseWhere, { OR: [{ lat: null }, { lng: null }] }],
            },
          })
        : Promise.resolve(null),
    ]);

    return {
      data: rows.map((p) => this.toPublic(p)),
      meta: {
        total,
        limit,
        offset,
        ...(unmapped !== null ? { unmapped } : {}),
      },
    };
  }

  /**
   * List properties owned by the given user. Used by owner / agent dashboards
   * to show "my listings". Honours the same `mode` / `status` filters as the
   * public marketplace list, but is always scoped by `ownerId`.
   */
  async listMine(
    userId: string,
    filter: FilterPropertiesDto,
  ): Promise<PaginatedProperties> {
    const limit = filter.limit ?? 20;
    const offset = filter.offset ?? 0;
    const where: Prisma.PropertyWhereInput = {
      ownerId: userId,
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.mode ? { mode: filter.mode } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.property.findMany({
        where,
        include: this.publicInclude(),
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      this.prisma.property.count({ where }),
    ]);
    return {
      data: rows.map((p) => this.toPublic(p)),
      meta: { total, limit, offset },
    };
  }

  /**
   * Properties the user may operate on (owned, mandated, or unmanaged org
   * listings). Used by the agent portfolio.
   */
  async listManaged(
    userId: string,
    filter: FilterPropertiesDto,
  ): Promise<PaginatedProperties> {
    const limit = filter.limit ?? 20;
    const offset = filter.offset ?? 0;
    const ids = await this.agencyAccess.listOperablePropertyIds(userId);
    if (ids.length === 0) {
      return { data: [], meta: { total: 0, limit, offset } };
    }
    const where: Prisma.PropertyWhereInput = {
      id: { in: ids },
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.mode ? { mode: filter.mode } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.property.findMany({
        where,
        include: this.publicInclude(),
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      this.prisma.property.count({ where }),
    ]);
    return {
      data: rows.map((p) => this.toPublic(p)),
      meta: { total, limit, offset },
    };
  }

  // ------------------------------------------------------------------
  // Update
  // ------------------------------------------------------------------

  async update(
    userId: string,
    id: string,
    dto: UpdatePropertyDto,
  ): Promise<PublicProperty> {
    const existing = await this.prisma.property.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'PROPERTY_NOT_FOUND',
        message: 'Property does not exist',
      });
    }

    // Enforce: an ACTIVE property cannot switch mode — must be archived first.
    if (
      dto.mode &&
      dto.mode !== existing.mode &&
      existing.status === PropertyStatus.ACTIVE
    ) {
      throw new BadRequestException({
        code: 'MODE_CHANGE_REQUIRES_ARCHIVE',
        message:
          'Cannot change mode on an ACTIVE property. Archive it first, then create a new listing.',
      });
    }

    // RBAC: only the owner of the property (or an AGENT/ADMIN of the managing org) can update.
    await this.assertCanWrite(userId, existing.id);

    if (dto.quartierId !== undefined) {
      const quartier = await this.prisma.quartier.findUnique({
        where: { id: dto.quartierId },
        include: { arrondissement: { include: { city: true } } },
      });
      if (!quartier) {
        throw new NotFoundException({
          code: 'QUARTIER_NOT_FOUND',
          message: 'Quartier does not exist',
        });
      }
      if (quartier.arrondissement.city.countryId !== existing.countryId) {
        throw new BadRequestException({
          code: 'QUARTIER_COUNTRY_MISMATCH',
          message: 'Quartier does not belong to the property country',
        });
      }
    }

    const nextMode = dto.mode ?? existing.mode;
    const shortStayFields = assertShortStayFields({
      mode: nextMode,
      minNights:
        dto.minNights !== undefined ? dto.minNights : existing.minNights,
      maxNights:
        dto.maxNights !== undefined ? dto.maxNights : existing.maxNights,
      checkInTime:
        dto.checkInTime !== undefined ? dto.checkInTime : existing.checkInTime,
      checkOutTime:
        dto.checkOutTime !== undefined
          ? dto.checkOutTime
          : existing.checkOutTime,
    });
    let nextListingStatus: ListingStatusValue | undefined;
    if (dto.listingStatus !== undefined) {
      nextListingStatus = coerceListingStatusForWrite(
        nextMode,
        dto.listingStatus,
      );
      assertListingStatusForMode(nextMode, nextListingStatus);
    } else if (dto.mode !== undefined && dto.mode === 'RENT_SHORT') {
      nextListingStatus = 'AVAILABLE';
    }

    const updated = await this.prisma.property.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.mode !== undefined ? { mode: dto.mode } : {}),
        ...(dto.price !== undefined
          ? { price: new Prisma.Decimal(dto.price) }
          : {}),
        ...(dto.currency !== undefined ? { currency: dto.currency } : {}),
        ...(dto.priceUnit !== undefined ? { priceUnit: dto.priceUnit } : {}),
        ...(dto.quartierId !== undefined ? { quartierId: dto.quartierId } : {}),
        ...(dto.address !== undefined ? { address: dto.address } : {}),
        ...(dto.lat !== undefined ? { lat: dto.lat } : {}),
        ...(dto.lng !== undefined ? { lng: dto.lng } : {}),
        ...(dto.bedrooms !== undefined ? { bedrooms: dto.bedrooms } : {}),
        ...shortStayFields,
        ...(dto.bathrooms !== undefined ? { bathrooms: dto.bathrooms } : {}),
        ...(dto.surface !== undefined ? { surface: dto.surface } : {}),
        ...(dto.floor !== undefined ? { floor: dto.floor } : {}),
        ...(dto.yearBuilt !== undefined ? { yearBuilt: dto.yearBuilt } : {}),
        ...(dto.condition !== undefined ? { condition: dto.condition } : {}),
        ...(dto.lotSize !== undefined ? { lotSize: dto.lotSize } : {}),
        ...(dto.parkingSpaces !== undefined
          ? { parkingSpaces: dto.parkingSpaces }
          : {}),
        ...(dto.orientation !== undefined
          ? { orientation: dto.orientation }
          : {}),
        ...(dto.landTitle !== undefined ? { landTitle: dto.landTitle } : {}),
        ...(dto.features !== undefined ? { features: dto.features } : {}),
        ...(dto.mapViews !== undefined ? { mapViews: dto.mapViews } : {}),
        ...(dto.visitEnabled !== undefined
          ? { visitEnabled: dto.visitEnabled }
          : {}),
        ...(dto.visitType !== undefined ? { visitType: dto.visitType } : {}),
        ...(dto.visitPrice !== undefined
          ? { visitPrice: new Prisma.Decimal(dto.visitPrice) }
          : {}),
        ...(dto.visitDuration !== undefined
          ? { visitDuration: dto.visitDuration }
          : {}),
        ...(dto.depositMonths !== undefined
          ? { depositMonths: dto.depositMonths }
          : {}),
        ...(dto.agencyFeeAmount !== undefined
          ? {
              agencyFeeAmount:
                dto.agencyFeeAmount === null
                  ? null
                  : new Prisma.Decimal(dto.agencyFeeAmount),
            }
          : {}),
        ...(nextListingStatus !== undefined
          ? { listingStatus: nextListingStatus }
          : {}),
        ...(dto.availableFrom !== undefined
          ? {
              availableFrom:
                dto.availableFrom === null ? null : new Date(dto.availableFrom),
            }
          : {}),
      },
      include: this.publicInclude(),
    });

    return this.toPublic(updated);
  }

  // ------------------------------------------------------------------
  // Archive
  // ------------------------------------------------------------------

  async archive(userId: string, id: string): Promise<PublicProperty> {
    const existing = await this.prisma.property.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'PROPERTY_NOT_FOUND',
        message: 'Property does not exist',
      });
    }
    await this.assertCanWrite(userId, id);

    if (existing.status === PropertyStatus.ARCHIVED) {
      return this.getOne(id);
    }

    const updated = await this.prisma.property.update({
      where: { id },
      data: { status: PropertyStatus.ARCHIVED },
      include: this.publicInclude(),
    });
    return this.toPublic(updated);
  }

  async publish(userId: string, id: string): Promise<PublicProperty> {
    const existing = await this.prisma.property.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'PROPERTY_NOT_FOUND',
        message: 'Property does not exist',
      });
    }
    await this.assertCanWrite(userId, id);
    if (
      existing.status !== PropertyStatus.DRAFT &&
      existing.status !== PropertyStatus.PAUSED
    ) {
      throw new BadRequestException({
        code: 'INVALID_STATUS_TRANSITION',
        message: 'Only DRAFT or PAUSED properties can be published',
      });
    }
    const updated = await this.prisma.property.update({
      where: { id },
      data: { status: PropertyStatus.ACTIVE },
      include: this.publicInclude(),
    });
    return this.toPublic(updated);
  }

  async pause(userId: string, id: string): Promise<PublicProperty> {
    const existing = await this.prisma.property.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'PROPERTY_NOT_FOUND',
        message: 'Property does not exist',
      });
    }
    await this.assertCanWrite(userId, id);
    if (existing.status !== PropertyStatus.ACTIVE) {
      throw new BadRequestException({
        code: 'INVALID_STATUS_TRANSITION',
        message: 'Only ACTIVE properties can be paused',
      });
    }
    const updated = await this.prisma.property.update({
      where: { id },
      data: { status: PropertyStatus.PAUSED },
      include: this.publicInclude(),
    });
    return this.toPublic(updated);
  }

  // ------------------------------------------------------------------
  // Views
  // ------------------------------------------------------------------

  /**
   * Record a unique daily view of a listing. Deduplicated by the
   * `(propertyId, viewerKey, viewDate)` unique constraint: one view per
   * identity (account first, install id otherwise) per UTC day. Views from
   * the owner or members of the managing organization are not counted, nor
   * are views of non-ACTIVE listings.
   */
  async recordView(
    userId: string | null,
    propertyId: string,
    deviceId?: string,
  ): Promise<{ counted: boolean }> {
    if (!userId && !deviceId) {
      throw new BadRequestException({
        code: 'DEVICE_ID_REQUIRED',
        message: 'Anonymous view requests must include a deviceId',
      });
    }
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
      select: { id: true, ownerId: true, organizationId: true, status: true },
    });
    if (!property) {
      throw new NotFoundException({
        code: 'PROPERTY_NOT_FOUND',
        message: 'Property does not exist',
      });
    }
    if (property.status !== 'ACTIVE') return { counted: false };

    if (userId) {
      if (userId === property.ownerId) return { counted: false };
      const membership = await this.prisma.organizationMember.findUnique({
        where: {
          userId_organizationId: {
            userId,
            organizationId: property.organizationId,
          },
        },
      });
      if (membership?.status === MemberStatus.ACTIVE) {
        return { counted: false };
      }
    }

    const viewerKey = userId ? `user:${userId}` : `device:${deviceId}`;
    const viewDate = new Date(new Date().toISOString().slice(0, 10));
    const result = await this.prisma.propertyView.createMany({
      data: [{ propertyId, viewerKey, viewDate }],
      skipDuplicates: true,
    });
    return { counted: result.count > 0 };
  }

  // ------------------------------------------------------------------
  // Internals
  // ------------------------------------------------------------------

  private async assertCanWrite(
    userId: string,
    propertyId: string,
  ): Promise<void> {
    await this.agencyAccess.assertCanOperateOnProperty(userId, propertyId);
  }

  /**
   * When creating for a third-party owner: resolve owner / CRM client + caller's
   * agency membership. Returns null for classic self-create.
   */
  private async resolveOnBehalfOwner(
    userId: string,
    dto: CreatePropertyDto,
  ): Promise<{
    ownerId: string | null;
    agencyClientId: string | null;
    agencyOrganizationId: string;
    assignedAgentId: string | null;
  } | null> {
    const refCount = [dto.agencyClientId, dto.ownerId, dto.ownerPhone].filter(
      Boolean,
    ).length;
    if (refCount === 0) return null;
    if (refCount > 1) {
      throw new BadRequestException({
        code: 'OWNER_REF_AMBIGUOUS',
        message:
          'Provide exactly one of agencyClientId, ownerId, or ownerPhone',
      });
    }

    const agencyMemberships = await this.prisma.organizationMember.findMany({
      where: {
        userId,
        status: MemberStatus.ACTIVE,
        role: { in: [OrgMemberRole.AGENT, OrgMemberRole.ADMIN] },
        organization: { type: OrganizationType.AGENCY },
      },
      select: {
        organizationId: true,
        role: true,
      },
    });
    if (agencyMemberships.length === 0) {
      throw new ForbiddenException({
        code: 'NOT_AGENCY_MEMBER',
        message:
          'Only agency agents or gérants can create a property for an owner',
      });
    }

    let agencyOrganizationId = dto.organizationId;
    let membership = agencyMemberships.find(
      (m) => m.organizationId === agencyOrganizationId,
    );
    if (!agencyOrganizationId) {
      if (agencyMemberships.length > 1) {
        throw new BadRequestException({
          code: 'MULTIPLE_AGENCY_MEMBERSHIPS',
          message:
            'An agent must belong to a single agency; ambiguous membership',
        });
      }
      membership = agencyMemberships[0];
      agencyOrganizationId = membership.organizationId;
    } else if (!membership) {
      throw new ForbiddenException({
        code: 'NOT_AGENCY_MEMBER',
        message: 'You are not a member of the given agency organization',
      });
    }

    let ownerId: string | null = null;
    let agencyClientId: string | null = null;

    if (dto.agencyClientId) {
      const client = await this.prisma.agencyClient.findFirst({
        where: {
          id: dto.agencyClientId,
          organizationId: agencyOrganizationId,
          archivedAt: null,
        },
        select: { id: true, userId: true },
      });
      if (!client) {
        throw new NotFoundException({
          code: 'AGENCY_CLIENT_NOT_FOUND',
          message: 'Client not found in this agency',
        });
      }
      agencyClientId = client.id;
      ownerId = client.userId;
    } else if (dto.ownerPhone) {
      const resolved = await this.users.resolveOrCreateByPhone(
        dto.ownerPhone,
        dto.ownerName,
      );
      ownerId = resolved.id;
    } else {
      const owner = await this.prisma.user.findUnique({
        where: { id: dto.ownerId! },
        select: { id: true },
      });
      if (!owner) {
        throw new NotFoundException({
          code: 'OWNER_NOT_FOUND',
          message: 'Target owner does not exist',
        });
      }
      ownerId = owner.id;
    }

    if (ownerId && ownerId === userId) {
      throw new BadRequestException({
        code: 'OWNER_IS_SELF',
        message:
          'Use self-create (omit ownerId/ownerPhone/agencyClientId) to list your own property',
      });
    }

    // Field agents are auto-assigned so they can operate immediately.
    // Gérants leave assignment open (they already operate via ADMIN role).
    const assignedAgentId =
      membership!.role === OrgMemberRole.AGENT ? userId : null;

    return { ownerId, agencyClientId, agencyOrganizationId, assignedAgentId };
  }

  /** Spec 15 B3 — include public exposé (favoris embarqués). */
  publicPropertyInclude(): Prisma.PropertyInclude {
    return this.publicInclude();
  }

  private publicInclude(): Prisma.PropertyInclude {
    return {
      quartier: {
        include: {
          arrondissement: {
            include: { city: true },
          },
        },
      },
      organization: {
        include: {
          members: {
            where: { role: 'AGENT', status: MemberStatus.ACTIVE },
            take: 1,
            include: { user: true },
          },
        },
      },
      media: { orderBy: { position: 'asc' } },
      leases: {
        where: { status: 'ACTIVE' },
        orderBy: { endDate: 'asc' },
        take: 1,
        select: { endDate: true },
      },
      _count: { select: { favorites: true, views: true } },
    };
  }

  private jsonStringArray(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is string => typeof item === 'string');
  }

  /** Spec 15 B3 — sérialisation publique réutilisable (favoris embarqués). */
  toPublic(
    p: Property & {
      quartier: {
        id: string;
        name: string;
        arrondissement?: {
          id: string;
          name: string;
          city?: { id: string; name: string };
        };
      };
      organization: {
        id: string;
        name: string;
        type: string;
        members?: Array<{
          id: string;
          user: { id: string; name: string | null; phone: string };
        }>;
      };
      media?: Array<{
        id: string;
        url: string;
        type: string;
        position: number;
      }>;
      features?: unknown;
      mapViews?: unknown;
      listingStatus?: string;
      availableFrom?: Date | null;
      isFeatured?: boolean;
      floor?: string | null;
      yearBuilt?: number | null;
      condition?: string | null;
      lotSize?: unknown;
      parkingSpaces?: number | null;
      orientation?: string | null;
      landTitle?: string | null;
      leases?: Array<{ endDate: Date }>;
      _count?: { favorites: number; views?: number };
    },
  ): PublicProperty {
    const arr = p.quartier.arrondissement;
    if (!arr) {
      throw new Error(
        'PropertiesService.toPublic: quartier.arrondissement missing — include chain broken',
      );
    }
    const city = arr.city;
    if (!city) {
      throw new Error(
        'PropertiesService.toPublic: arrondissement.city missing — include chain broken',
      );
    }
    const org = {
      id: p.organization.id,
      name: p.organization.name,
      type: p.organization.type,
    };
    const member = p.organization.members?.[0];
    const agent = member
      ? {
          id: member.user.id,
          name: member.user.name ?? 'Agent',
          phone: member.user.phone ?? null,
        }
      : null;
    const media = [...(p.media ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((m) => ({
        id: m.id,
        url: m.url,
        type: m.type,
        position: m.position,
      }));

    const rawStatus = isListingStatusValue(p.listingStatus)
      ? p.listingStatus
      : 'AVAILABLE';
    const resolved = resolvePublicListing({
      mode: p.mode,
      listingStatus: rawStatus,
      availableFrom: p.availableFrom ?? null,
      activeLeaseEndDate: p.leases?.[0]?.endDate ?? null,
    });

    return {
      id: p.id,
      title: p.title,
      description: p.description,
      type: p.type,
      mode: p.mode,
      status: p.status,
      price: Number(p.price),
      currency: p.currency,
      priceUnit: p.priceUnit,
      address: p.address,
      lat: p.lat,
      lng: p.lng,
      bedrooms: p.bedrooms,
      minNights: p.minNights ?? null,
      maxNights: p.maxNights ?? null,
      checkInTime: p.checkInTime ?? null,
      checkOutTime: p.checkOutTime ?? null,
      bathrooms: p.bathrooms,
      surface: p.surface,
      visitEnabled: p.visitEnabled,
      visitType: p.visitType,
      visitPrice: p.visitPrice !== null ? Number(p.visitPrice) : null,
      visitDuration: p.visitDuration,
      depositMonths: p.depositMonths ?? null,
      agencyFeeAmount:
        p.agencyFeeAmount !== null ? Number(p.agencyFeeAmount) : null,
      features: this.jsonStringArray(p.features),
      listingStatus: resolved.listingStatus,
      availableFrom: resolved.availableFrom,
      isFeatured: Boolean(p.isFeatured),
      floor: p.floor ?? null,
      yearBuilt: p.yearBuilt ?? null,
      condition: p.condition ?? null,
      lotSize: p.lotSize != null ? Number(p.lotSize) : null,
      parkingSpaces: p.parkingSpaces ?? null,
      orientation: p.orientation ?? null,
      landTitle: p.landTitle ?? null,
      mapViews: filterMapViews(p.mapViews),
      media,
      quartier: {
        id: p.quartier.id,
        name: p.quartier.name,
        arrondissement: {
          id: arr.id,
          name: arr.name,
          city: {
            id: city.id,
            name: city.name,
          },
        },
      },
      organization: org,
      ownerOrg: org,
      agent,
      ownerId: p.ownerId,
      favoriteCount: p._count?.favorites ?? 0,
      viewCount: p._count?.views ?? 0,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    };
  }
}
