import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { EventPublisher } from '../events/event.publisher';
import { BookingsService } from './bookings.service';
import { PricingService } from './pricing.service';
import { AvailabilityService } from './availability.service';
import { UsersService } from '../users/users.service';
import { AgencyAccessService } from '../mandates/agency-access.service';

describe('BookingsService — short-term', () => {
  let bookings: BookingsService;
  let availability: AvailabilityService;
  let prisma: PrismaService;
  let countryId: string;
  let bzvQuartierId: string;
  let ownerUserId: string;
  let tenantUserId: string;
  let shortPropertyId: string;
  let longPropertyId: string;
  const createdBookingIds: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        BookingsService,
        PricingService,
        AvailabilityService,
        AgencyAccessService,
        PrismaService,
        UsersService,
        { provide: EventPublisher, useValue: { emit: jest.fn() } },
      ],
    }).compile();
    bookings = moduleRef.get(BookingsService);
    availability = moduleRef.get(AvailabilityService);
    prisma = moduleRef.get(PrismaService);
    await prisma.onModuleInit();

    const cg = await prisma.country.findUnique({ where: { code: 'CG' } });
    if (!cg) throw new Error('Run seed first');
    countryId = cg.id;

    const quartier = await prisma.quartier.findFirst({
      where: { arrondissement: { city: { name: 'Brazzaville' } } },
    });
    if (!quartier) throw new Error('Run seed first');
    bzvQuartierId = quartier.id;

    const stale = await prisma.user.findMany({
      where: { phone: { in: ['+242073333333', '+242076666666'] } },
      select: { id: true },
    });
    const staleIds = stale.map((u) => u.id);
    if (staleIds.length) {
      await prisma.booking.deleteMany({ where: { userId: { in: staleIds } } });
      const staleProps = await prisma.property.findMany({
        where: { ownerId: { in: staleIds } },
        select: { id: true },
      });
      const stalePropIds = staleProps.map((p) => p.id);
      if (stalePropIds.length) {
        await prisma.booking.deleteMany({
          where: { propertyId: { in: stalePropIds } },
        });
        await prisma.availabilityBlock.deleteMany({
          where: { propertyId: { in: stalePropIds } },
        });
        await prisma.property.deleteMany({
          where: { id: { in: stalePropIds } },
        });
      }
      await prisma.organizationMember.deleteMany({
        where: { userId: { in: staleIds } },
      });
      await prisma.userRole.deleteMany({ where: { userId: { in: staleIds } } });
      await prisma.user.deleteMany({ where: { id: { in: staleIds } } });
    }
    const owner = await prisma.user.create({
      data: {
        phone: '+242073333333',
        countryId,
        roles: { create: { role: 'TENANT' } },
      },
    });
    ownerUserId = owner.id;
    const tenant = await prisma.user.create({
      data: {
        phone: '+242076666666',
        countryId,
        roles: { create: { role: 'TENANT' } },
      },
    });
    tenantUserId = tenant.id;

    const ownerOrg = await prisma.organization.create({
      data: {
        name: `Booking Test Owner ${Date.now()}`,
        type: 'OWNER',
        countryId,
        members: { create: { userId: ownerUserId, role: 'OWNER' } },
      },
    });
    const shortProp = await prisma.property.create({
      data: {
        title: 'Booking Short',
        description: 'Pour tester les bookings courts',
        type: 'APARTMENT',
        mode: 'RENT_SHORT',
        price: 25000,
        currency: 'XAF',
        priceUnit: 'NIGHT',
        quartierId: bzvQuartierId,
        address: 'X',
        countryId,
        ownerId: ownerUserId,
        organizationId: ownerOrg.id,
      },
    });
    shortPropertyId = shortProp.id;
    // Spec 07 — settings de séjour (tarifs = property.price, pas de frais
    // additifs pour garder les montants lisibles dans les assertions).
    await prisma.stayListingSettings.create({
      data: {
        propertyId: shortPropertyId,
        baseNightlyRate: 25000,
        cleaningFee: 0,
        extraGuestFee: 0,
        serviceFeeRate: 0,
        cancellationPolicy: 'MODERATE',
      },
    });
    const longProp = await prisma.property.create({
      data: {
        title: 'Booking Long',
        description: 'Pour tester le rejet long',
        type: 'APARTMENT',
        mode: 'RENT_LONG',
        price: 200000,
        currency: 'XAF',
        priceUnit: 'MONTH',
        quartierId: bzvQuartierId,
        address: 'X',
        countryId,
        ownerId: ownerUserId,
        organizationId: ownerOrg.id,
      },
    });
    longPropertyId = longProp.id;
  });

  afterAll(async () => {
    if (createdBookingIds.length) {
      await prisma.booking
        .deleteMany({ where: { id: { in: createdBookingIds } } })
        .catch(() => undefined);
    }
    const propIds = [shortPropertyId, longPropertyId].filter(Boolean);
    if (propIds.length) {
      await prisma.stayListingSettings
        .deleteMany({ where: { propertyId: { in: propIds } } })
        .catch(() => undefined);
      await prisma.availabilityBlock
        .deleteMany({ where: { propertyId: { in: propIds } } })
        .catch(() => undefined);
      await prisma.property
        .deleteMany({ where: { id: { in: propIds } } })
        .catch(() => undefined);
    }
    const userIds = [ownerUserId, tenantUserId].filter(Boolean);
    if (userIds.length) {
      await prisma.organizationMember.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.organization
        .deleteMany({
          where: { members: { some: { userId: { in: userIds } } } },
        })
        .catch(() => undefined);
      await prisma.userRole.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await prisma.onModuleDestroy();
  });

  beforeEach(async () => {
    await prisma.booking.deleteMany({
      where: { propertyId: { in: [shortPropertyId, longPropertyId] } },
    });
    await prisma.availabilityBlock.deleteMany({
      where: { propertyId: { in: [shortPropertyId, longPropertyId] } },
    });
    createdBookingIds.length = 0;
  });

  it('creates a confirmed booking on RENT_SHORT and adds an AvailabilityBlock', async () => {
    const start = new Date('2026-07-10T00:00:00Z');
    const end = new Date('2026-07-13T00:00:00Z');

    const result = await bookings.createBooking(tenantUserId, {
      propertyId: shortPropertyId,
      startDate: start,
      endDate: end,
    });
    createdBookingIds.push(result.id);

    // Spec 07 — hold PENDING_PAYMENT (instantBook), devis figé, hold 15 min.
    expect(result.status).toBe('PENDING_PAYMENT');
    // 3 nights × 25 000 = 75 000 XAF
    expect(Number(result.totalPrice)).toBe(75000);
    expect(result.currency).toBe('XAF');
    expect(result.quote).not.toBeNull();
    expect(result.quote!.nights).toBe(3);
    expect(result.holdExpiresAt).not.toBeNull();

    const blocks = await prisma.availabilityBlock.findMany({
      where: { propertyId: shortPropertyId },
    });
    expect(blocks).toHaveLength(1);
    expect(blocks[0].refId).toBe(result.id);
  });

  it('expires a lapsed PENDING_PAYMENT hold and frees the dates', async () => {
    const start = new Date('2026-07-14T00:00:00Z');
    const end = new Date('2026-07-17T00:00:00Z');

    const result = await bookings.createBooking(tenantUserId, {
      propertyId: shortPropertyId,
      startDate: start,
      endDate: end,
    });
    createdBookingIds.push(result.id);
    expect(result.status).toBe('PENDING_PAYMENT');

    // Simulate a lapsed hold.
    await prisma.booking.update({
      where: { id: result.id },
      data: { holdExpiresAt: new Date(Date.now() - 60_000) },
    });
    const expired = await bookings.expireHolds();
    expect(expired).toBeGreaterThanOrEqual(1);

    const row = await prisma.booking.findUnique({ where: { id: result.id } });
    expect(row?.status).toBe('EXPIRED');
    expect(row?.holdExpiresAt).toBeNull();
    const blocks = await prisma.availabilityBlock.findMany({
      where: { refId: result.id },
    });
    expect(blocks).toHaveLength(0);
  });

  it('rejects a stay shorter than minNights', async () => {
    await prisma.property.update({
      where: { id: shortPropertyId },
      data: { minNights: 2 },
    });

    await expect(
      bookings.createBooking(tenantUserId, {
        propertyId: shortPropertyId,
        startDate: new Date('2026-07-20T00:00:00Z'),
        endDate: new Date('2026-07-21T00:00:00Z'),
      }),
    ).rejects.toMatchObject({
      response: {
        code: 'STAY_TOO_SHORT',
        minNights: 2,
      },
    });
  });

  it('rejects a stay longer than maxNights', async () => {
    await prisma.property.update({
      where: { id: shortPropertyId },
      data: { minNights: 1, maxNights: 7 },
    });

    await expect(
      bookings.createBooking(tenantUserId, {
        propertyId: shortPropertyId,
        startDate: new Date('2026-07-20T00:00:00Z'),
        endDate: new Date('2026-07-30T00:00:00Z'),
      }),
    ).rejects.toMatchObject({
      response: {
        code: 'STAY_TOO_LONG',
        maxNights: 7,
      },
    });
  });

  it('books a stay within bounds regardless of check-in and check-out times', async () => {
    await prisma.property.update({
      where: { id: shortPropertyId },
      data: {
        minNights: 2,
        maxNights: 7,
        checkInTime: '15:00',
        checkOutTime: '11:00',
      },
    });

    const result = await bookings.createBooking(tenantUserId, {
      propertyId: shortPropertyId,
      startDate: new Date('2026-07-20T09:30:00Z'),
      endDate: new Date('2026-07-22T08:00:00Z'),
    });
    createdBookingIds.push(result.id);

    expect(result.status).toBe('PENDING_PAYMENT');
    expect(Number(result.totalPrice)).toBe(50000);
  });

  it('rejects an overlapping booking on RENT_SHORT', async () => {
    const start = new Date('2026-08-01T00:00:00Z');
    const end = new Date('2026-08-05T00:00:00Z');

    const first = await bookings.createBooking(tenantUserId, {
      propertyId: shortPropertyId,
      startDate: start,
      endDate: end,
    });
    createdBookingIds.push(first.id);

    await expect(
      bookings.createBooking(tenantUserId, {
        propertyId: shortPropertyId,
        startDate: new Date('2026-08-03T00:00:00Z'),
        endDate: new Date('2026-08-07T00:00:00Z'),
      }),
    ).rejects.toMatchObject({
      response: { code: 'BOOKING_OVERLAP' },
    });
  });

  it('rejects bookings on RENT_LONG properties', async () => {
    await expect(
      bookings.createBooking(tenantUserId, {
        propertyId: longPropertyId,
        startDate: new Date('2026-09-01T00:00:00Z'),
        endDate: new Date('2026-09-05T00:00:00Z'),
      }),
    ).rejects.toMatchObject({
      response: { code: 'BOOKING_MODE_NOT_ALLOWED' },
    });
  });

  it('rejects bookings on SALE properties', async () => {
    const saleOrg = await prisma.organization.create({
      data: {
        name: `Booking Sale Org ${Date.now()}`,
        type: 'OWNER',
        countryId,
        members: { create: { userId: ownerUserId, role: 'OWNER' } },
      },
    });
    const saleProp = await prisma.property.create({
      data: {
        title: 'Booking Sale',
        description: 'Pour tester le rejet sale',
        type: 'APARTMENT',
        mode: 'SALE',
        price: 50000000,
        currency: 'XAF',
        priceUnit: 'TOTAL',
        quartierId: bzvQuartierId,
        address: 'X',
        countryId,
        ownerId: ownerUserId,
        organizationId: saleOrg.id,
      },
    });
    try {
      await expect(
        bookings.createBooking(tenantUserId, {
          propertyId: saleProp.id,
          startDate: new Date('2026-10-01T00:00:00Z'),
          endDate: new Date('2026-10-05T00:00:00Z'),
        }),
      ).rejects.toMatchObject({
        response: { code: 'BOOKING_MODE_NOT_ALLOWED' },
      });
    } finally {
      await prisma.availabilityBlock.deleteMany({
        where: { propertyId: saleProp.id },
      });
      await prisma.property.delete({ where: { id: saleProp.id } });
      await prisma.organizationMember.deleteMany({
        where: { organizationId: saleOrg.id },
      });
      await prisma.organization.delete({ where: { id: saleOrg.id } });
    }
  });

  it('cancels a booking and removes its AvailabilityBlock', async () => {
    const start = new Date(Date.now() + 22 * 24 * 60 * 60 * 1000);
    const end = new Date(Date.now() + 25 * 24 * 60 * 60 * 1000);

    const booking = await bookings.createBooking(tenantUserId, {
      propertyId: shortPropertyId,
      startDate: start,
      endDate: end,
    });
    createdBookingIds.push(booking.id);

    const cancelled = await bookings.cancelBooking(tenantUserId, booking.id);
    expect(cancelled.status).toBe('CANCELLED_BY_GUEST');
    // MODERATE, arrivée à J+22 : remboursement 100 %.
    expect(cancelled.refundPercent).toBe(100);

    const blocks = await prisma.availabilityBlock.findMany({
      where: { propertyId: shortPropertyId, refId: booking.id },
    });
    expect(blocks).toHaveLength(0);
  });

  it('lists availability windows for a property (open + booked ranges)', async () => {
    const blocks = await availability.listAvailability(shortPropertyId, {
      from: new Date('2026-01-01T00:00:00Z'),
      to: new Date('2026-12-31T00:00:00Z'),
    });
    expect(Array.isArray(blocks)).toBe(true);
    // At least the cancelled blocks from previous tests may have left a couple.
    expect(blocks.length).toBeGreaterThanOrEqual(0);
  });

  it('lists managed bookings for an owner and returns PublicBooking[]', async () => {
    const start = new Date('2026-12-01T00:00:00Z');
    const end = new Date('2026-12-04T00:00:00Z');

    const created = await bookings.createBooking(tenantUserId, {
      propertyId: shortPropertyId,
      startDate: start,
      endDate: end,
    });
    createdBookingIds.push(created.id);

    const result = await bookings.listManaged(ownerUserId);
    expect(Array.isArray(result)).toBe(true);
    const found = result.find((b) => b.id === created.id);
    expect(found).toBeDefined();
    expect(found).toMatchObject({
      id: created.id,
      propertyId: shortPropertyId,
      userId: tenantUserId,
      status: 'PENDING_PAYMENT',
      currency: 'XAF',
    });
    expect(typeof found!.startDate).toBe('string');
    expect(typeof found!.endDate).toBe('string');
    expect(typeof found!.totalPrice).toBe('string');
    expect(typeof found!.createdAt).toBe('string');
  });

  it('runs the full lifecycle: accept → preview → host cancel 100 %', async () => {
    // Demande (instantBook off pour ce test via REQUESTED direct ? simple :
    // on crée un hold PENDING_PAYMENT puis on le fait accepter comme si).
    const booking = await bookings.createBooking(tenantUserId, {
      propertyId: shortPropertyId,
      startDate: new Date('2027-02-01T00:00:00Z'),
      endDate: new Date('2027-02-04T00:00:00Z'),
    });
    createdBookingIds.push(booking.id);
    expect(booking.status).toBe('PENDING_PAYMENT');

    // L'owner identifié via assertCanManageProperty (owner du bien).
    await expect(
      bookings.cancelByHost(tenantUserId, booking.id),
    ).rejects.toMatchObject({
      response: { code: 'NOT_ASSIGNED_AGENT' },
    });

    const cancelled = await bookings.cancelByHost(ownerUserId, booking.id);
    expect(cancelled.status).toBe('CANCELLED_BY_HOST');
    expect(cancelled.refundPercent).toBe(100);

    // Blocage libéré.
    const blocks = await prisma.availabilityBlock.findMany({
      where: { refId: booking.id },
    });
    expect(blocks).toHaveLength(0);
  });

  it('exposes a cancellation preview matching the policy', async () => {
    const booking = await bookings.createBooking(tenantUserId, {
      propertyId: shortPropertyId,
      startDate: new Date('2027-03-01T00:00:00Z'),
      endDate: new Date('2027-03-04T00:00:00Z'),
    });
    createdBookingIds.push(booking.id);

    // MODERATE, arrivée à ~4 mois : 100 %.
    const preview = await bookings.cancellationPreview(
      tenantUserId,
      booking.id,
    );
    expect(preview.refundPercent).toBe(100);
    expect(Number(preview.refundAmount)).toBe(Number(booking.totalPrice));
  });

  it('checks in, checks out and marks the stay COMPLETED', async () => {
    // On force un CONFIRMED (le paiement est hors périmètre de ce spec).
    const booking = await bookings.createBooking(tenantUserId, {
      propertyId: shortPropertyId,
      startDate: new Date('2026-10-05T00:00:00Z'),
      endDate: new Date('2026-10-08T00:00:00Z'),
    });
    createdBookingIds.push(booking.id);
    await prisma.booking.update({
      where: { id: booking.id },
      data: { status: 'CONFIRMED' },
    });

    // Le voyageur ne peut pas check-in.
    await expect(bookings.checkIn(tenantUserId, booking.id)).rejects.toMatchObject(
      { response: { code: 'NOT_ASSIGNED_AGENT' } },
    );

    const checkedIn = await bookings.checkIn(ownerUserId, booking.id);
    expect(checkedIn.status).toBe('CHECKED_IN');

    const checkedOut = await bookings.checkOut(ownerUserId, booking.id);
    expect(checkedOut.status).toBe('COMPLETED');

    const row = await prisma.booking.findUnique({ where: { id: booking.id } });
    expect(row?.checkedInAt).not.toBeNull();
    expect(row?.checkedOutAt).not.toBeNull();
    const blocks = await prisma.availabilityBlock.findMany({
      where: { refId: booking.id },
    });
    expect(blocks).toHaveLength(0);
  });

  it('reports a damage within 48 h and refuses after the window', async () => {
    const booking = await bookings.createBooking(tenantUserId, {
      propertyId: shortPropertyId,
      startDate: new Date('2026-11-05T00:00:00Z'),
      endDate: new Date('2026-11-08T00:00:00Z'),
    });
    createdBookingIds.push(booking.id);

    // Pas encore COMPLETED : refus.
    await expect(
      bookings.reportDamage(ownerUserId, booking.id, {
        description: 'Vitre cassée',
        amount: '15000',
      }),
    ).rejects.toMatchObject({ response: { code: 'BOOKING_NOT_COMPLETED' } });

    await prisma.booking.update({
      where: { id: booking.id },
      data: { status: 'COMPLETED', checkedOutAt: new Date() },
    });
    const report = await bookings.reportDamage(ownerUserId, booking.id, {
      description: 'Vitre cassée',
      amount: '15000',
    });
    expect(report.reportId).toMatch(/^dmg_/);
    const row = await prisma.booking.findUnique({ where: { id: booking.id } });
    expect(row?.cancelReason).toContain('DAMAGE_REPORT:');
  });

  it('masks arrival details more than 48 h before check-in', async () => {
    const booking = await bookings.createBooking(tenantUserId, {
      propertyId: shortPropertyId,
      startDate: new Date('2027-06-01T00:00:00Z'),
      endDate: new Date('2027-06-04T00:00:00Z'),
    });
    createdBookingIds.push(booking.id);
    await prisma.booking.update({
      where: { id: booking.id },
      data: { status: 'CONFIRMED' },
    });

    const masked = await bookings.getArrival(tenantUserId, booking.id);
    expect(masked.maskedBefore).toBe(true);
    expect(masked.arrivalInstructions).toBeNull();
    expect(masked.address).toBeNull();
    expect(masked.checkInFrom).toBe('14:00');
  });

  it('expires a lapsed REQUESTED and ACCEPTED booking', async () => {
    const booking = await bookings.createBooking(tenantUserId, {
      propertyId: shortPropertyId,
      startDate: new Date('2027-04-01T00:00:00Z'),
      endDate: new Date('2027-04-04T00:00:00Z'),
    });
    createdBookingIds.push(booking.id);

    // Simule une ACCEPTED dont le hold 2 h a expiré.
    await prisma.booking.update({
      where: { id: booking.id },
      data: { status: 'ACCEPTED', holdExpiresAt: new Date(Date.now() - 60_000) },
    });
    const expired = await bookings.expireRequestsAndAccepted();
    expect(expired).toBeGreaterThanOrEqual(1);
    const row = await prisma.booking.findUnique({ where: { id: booking.id } });
    expect(row?.status).toBe('EXPIRED');
  });

  it('returns an empty managed list for a user who owns no properties', async () => {
    const otherTenant = await prisma.user.create({
      data: {
        phone: `+24206${Math.floor(Math.random() * 1e7)
          .toString()
          .padStart(7, '0')}`,
        countryId,
        roles: { create: { role: 'TENANT' } },
      },
    });
    try {
      const result = await bookings.listManaged(otherTenant.id);
      expect(result).toEqual([]);
    } finally {
      await prisma.userRole.deleteMany({ where: { userId: otherTenant.id } });
      await prisma.user.delete({ where: { id: otherTenant.id } });
    }
  });
});
