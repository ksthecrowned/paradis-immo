import { apiFetch } from '@/lib/api';

export type MemberRole = 'OWNER' | 'ADMIN' | 'AGENT';

export interface TeamMember {
  userId: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  /** Mandats en cours confiés à ce membre. */
  mandates: number;
  role: MemberRole;
  status: 'ACTIVE' | 'DISABLED';
  joinedAt: string;
}

export interface TeamInvitation {
  id: string;
  role: MemberRole;
  phone: string | null;
  email: string | null;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED' | 'REVOKED';
  expiresAt: string;
  createdAt: string;
  /** Présent seulement à la création : le lien n'est pas conservé en clair. */
  inviteUrl?: string;
}

const base = (orgId: string): string =>
  `/organizations/${encodeURIComponent(orgId)}`;

export function listMembers(orgId: string): Promise<TeamMember[]> {
  return apiFetch<TeamMember[]>(`${base(orgId)}/members`);
}

export function updateMember(
  orgId: string,
  userId: string,
  input: { role?: MemberRole; status?: TeamMember['status'] },
): Promise<TeamMember> {
  return apiFetch<TeamMember>(`${base(orgId)}/members/${userId}`, {
    method: 'PATCH',
    body: input,
  });
}

export function removeMember(
  orgId: string,
  userId: string,
): Promise<{ removed: boolean; mandatesReassigned: number }> {
  return apiFetch(`${base(orgId)}/members/${userId}`, { method: 'DELETE' });
}

export function leaveOrganization(orgId: string): Promise<unknown> {
  return apiFetch(`${base(orgId)}/leave`, { method: 'POST', body: {} });
}

export function listInvitations(orgId: string): Promise<TeamInvitation[]> {
  return apiFetch<TeamInvitation[]>(`${base(orgId)}/invitations`);
}

export function invite(
  orgId: string,
  input: { email?: string; phone?: string; role: MemberRole },
): Promise<TeamInvitation> {
  return apiFetch<TeamInvitation>(`${base(orgId)}/invitations`, {
    method: 'POST',
    body: input,
  });
}

export function revokeInvitation(orgId: string, id: string): Promise<unknown> {
  return apiFetch(`${base(orgId)}/invitations/${id}`, { method: 'DELETE' });
}

export function memberRoleLabel(role: string): string {
  return (
    { OWNER: 'Propriétaire', ADMIN: 'Gérant', AGENT: 'Agent' }[role] ?? role
  );
}

// ------------------------------------------------------------------- zones

export function getServiceAreas(
  orgId: string,
): Promise<{ quartiers: Array<{ id: string; name: string }> }> {
  return apiFetch(`${base(orgId)}/service-areas`);
}

export function saveServiceAreas(
  orgId: string,
  quartierIds: string[],
): Promise<{ quartierIds: string[] }> {
  return apiFetch(`${base(orgId)}/service-areas`, {
    method: 'PUT',
    body: { quartierIds },
  });
}
