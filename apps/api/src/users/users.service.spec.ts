import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OtpStore } from '../auth/otp.store';
import { AuthService } from '../auth/auth.service';
import { EmailService } from '../auth/email.service';
import { InfobipOtpService } from '../auth/infobip-otp.service';
import { MagicLinkStore } from '../auth/magic-link.store';
import { AgencyAccessService } from '../mandates/agency-access.service';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let users: UsersService;
  let prisma: PrismaService;
  let otpStore: OtpStore;
  let auth: AuthService;
  let userId: string;
  const phone = '+242067777777';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        OtpStore,
        MagicLinkStore,
        EmailService,
        PrismaService,
        InfobipOtpService,
        AgencyAccessService,
        UsersService,
        {
          provide: JwtService,
          useValue: {
            signAsync: jest.fn(
              async (payload) =>
                `token.${Buffer.from(
                  `${payload.sub}-${payload.jti ?? 'access'}-${Date.now()}-${Math.random()}`,
                ).toString('base64url')}`,
            ),
            verifyAsync: jest.fn(async () => ({})),
          },
        },
      ],
    }).compile();
    users = moduleRef.get(UsersService);
    prisma = moduleRef.get(PrismaService);
    otpStore = moduleRef.get(OtpStore);
    auth = moduleRef.get(AuthService);
    await prisma.onModuleInit();

    await prisma.user.deleteMany({ where: { phone } }).catch(() => undefined);
    await auth.requestOtp({ phone, purpose: 'REGISTER' });
    const code = await otpStore.peek(phone);
    const result = await auth.verifyOtp({
      phone,
      code: code!,
      purpose: 'REGISTER',
    });
    userId = result.user.id;
  });

  afterAll(async () => {
    if (userId) {
      await prisma.refreshToken.deleteMany({ where: { userId } });
      await prisma.userRole.deleteMany({ where: { userId } });
      await prisma.user.deleteMany({ where: { id: userId } });
    }
    await prisma.onModuleDestroy();
  });

  it('getMe returns the authenticated user', async () => {
    const me = await users.getMe(userId);
    expect(me.id).toBe(userId);
    expect(me.phone).toBe(phone);
    expect(me.roles).toContain('TENANT');
    expect(me.notificationChannel).toBe('WHATSAPP');
  });

  it('getMe throws 404 for unknown user', async () => {
    await expect(users.getMe('usr_does_not_exist')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('updateMe patches name and avatarUrl', async () => {
    const updated = await users.updateMe(userId, {
      name: 'Jean Test',
      avatarUrl: 'https://cdn.example.com/avatars/jean.png',
    });
    expect(updated.name).toBe('Jean Test');
    expect(updated.avatarUrl).toBe('https://cdn.example.com/avatars/jean.png');
  });

  it('updateMe patches email', async () => {
    const updated = await users.updateMe(userId, {
      email: 'jean@example.com',
    });
    expect(updated.email).toBe('jean@example.com');
  });

  it('updateMe patches notificationChannel to SMS', async () => {
    const updated = await users.updateMe(userId, {
      notificationChannel: 'SMS',
    });
    expect(updated.notificationChannel).toBe('SMS');
    const again = await users.getMe(userId);
    expect(again.notificationChannel).toBe('SMS');
  });

  it('updateMe keeps an explicit PUSH preference (WhatsApp is only the default)', async () => {
    const updated = await users.updateMe(userId, {
      notificationChannel: 'PUSH',
    });
    expect(updated.notificationChannel).toBe('PUSH');
    const again = await users.getMe(userId);
    expect(again.notificationChannel).toBe('PUSH');
  });

  it('listMyOrganizations returns [] when user has none', async () => {
    const orgs = await users.listMyOrganizations(userId);
    expect(orgs).toEqual([]);
  });

  it('includes storefront completion status for active organization members', async () => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { countryId: true },
    });
    const organization = await prisma.organization.create({
      data: {
        name: 'Users Spec Agency',
        type: 'AGENCY',
        countryId: user.countryId,
        members: { create: { userId, role: 'ADMIN' } },
      },
    });
    try {
      expect(await users.listMyOrganizations(userId)).toContainEqual({
        id: organization.id,
        name: organization.name,
        type: 'AGENCY',
        memberRole: 'ADMIN',
        shortName: null,
      });
    } finally {
      await prisma.organizationMember.deleteMany({
        where: { organizationId: organization.id },
      });
      await prisma.organization.delete({ where: { id: organization.id } });
    }
  });

  it('updateMe patches seeker prefs and completeSeekerSetup', async () => {
    const q = await prisma.quartier.findFirst({
      where: { name: 'Poto-Poto-Centre' },
    });
    expect(q).toBeTruthy();

    const updated = await users.updateMe(userId, {
      seekerIntent: 'RENT',
      seekerExperience: 'FIRST_TIME',
      budgetMinXaf: 100_000,
      budgetMaxXaf: 250_000,
      preferredQuartierIds: [q!.id],
      completeSeekerSetup: true,
    });

    expect(updated.seekerIntent).toBe('RENT');
    expect(updated.seekerExperience).toBe('FIRST_TIME');
    expect(updated.budgetMinXaf).toBe(100_000);
    expect(updated.budgetMaxXaf).toBe(250_000);
    expect(updated.preferredQuartierIds).toEqual([q!.id]);
    expect(updated.seekerSetupCompletedAt).toBeTruthy();
  });

  it('updateMe accepts VISIT and ALL_OPTIONS seekerIntent', async () => {
    const visit = await users.updateMe(userId, { seekerIntent: 'VISIT' });
    expect(visit.seekerIntent).toBe('VISIT');

    const all = await users.updateMe(userId, {
      seekerIntent: 'ALL_OPTIONS',
    });
    expect(all.seekerIntent).toBe('ALL_OPTIONS');
  });

  it('updateMe rejects more than 3 preferredQuartierIds', async () => {
    await expect(
      users.updateMe(userId, {
        preferredQuartierIds: ['a', 'b', 'c', 'd'],
      }),
    ).rejects.toThrow();
  });

  it('updateMe rejects budgetMin > budgetMax', async () => {
    await expect(
      users.updateMe(userId, {
        budgetMinXaf: 500_000,
        budgetMaxXaf: 100_000,
      }),
    ).rejects.toThrow();
  });
});
