import { apiFetch } from '@/lib/api';
import type { PublicLease, PublicRentScheduleEntry } from '@/lib/lease-rules';

export * from '@/lib/lease-rules';

export async function listMyLeases(): Promise<PublicLease[]> {
  return apiFetch<PublicLease[]>('/leases/my');
}

export async function getLease(id: string): Promise<PublicLease> {
  return apiFetch<PublicLease>(`/leases/${id}`);
}

export async function getLeaseSchedule(
  leaseId: string,
): Promise<PublicRentScheduleEntry[]> {
  return apiFetch<PublicRentScheduleEntry[]>(`/leases/${leaseId}/schedule`);
}
