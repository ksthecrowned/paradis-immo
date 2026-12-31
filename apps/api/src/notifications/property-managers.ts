import { MemberStatus, OrgMemberRole } from '@prisma/client';
import { operableMandateFilter } from '../mandates/agency-access.service';
import type { PrismaService } from '../prisma/prisma.service';

/**
 * Personnes à prévenir côté gestion d'un bien : l'agent assigné au mandat, à
 * défaut les gérants de l'agence ; sans mandat, le propriétaire et les gérants
 * de l'organisation du bien.
 */
export async function propertyManagerIds(
  prisma: PrismaService,
  propertyId: string,
): Promise<string[]> {
  const admins = {
    where: {
      status: MemberStatus.ACTIVE,
      role: { in: [OrgMemberRole.ADMIN, OrgMemberRole.OWNER] },
    },
    select: { userId: true },
  };
  const property = await prisma.property.findUnique({
    where: { id: propertyId },
    select: {
      ownerId: true,
      organization: { select: { members: admins } },
      mandates: {
        where: operableMandateFilter(),
        take: 1,
        select: {
          assignedAgentId: true,
          organization: { select: { members: admins } },
        },
      },
    },
  });
  if (!property) return [];
  const mandate = property.mandates[0];
  if (mandate?.assignedAgentId) return [mandate.assignedAgentId];
  const ids = mandate
    ? mandate.organization.members.map((m) => m.userId)
    : [
        ...(property.ownerId ? [property.ownerId] : []),
        ...property.organization.members.map((m) => m.userId),
      ];
  return [...new Set(ids)];
}
