import { apiFetch } from '@/lib/api';

export type InspectionType = 'CHECK_IN' | 'CHECK_OUT';
export type ItemCondition = 'NEW' | 'GOOD' | 'WORN' | 'DAMAGED' | 'MISSING';

export interface InspectionItem {
  id: string;
  label: string;
  condition: ItemCondition;
  comment: string | null;
  photoKeys: string[];
  photoUrls: string[];
}

export interface Inspection {
  id: string;
  leaseId: string;
  type: InspectionType;
  performedAt: string;
  meters: { water?: string; electricity?: string } | null;
  keys: Array<{ label: string; count: number }> | null;
  generalComment: string | null;
  managerSignedAt: string | null;
  tenantSignedAt: string | null;
  reservesUntil: string | null;
  rooms: Array<{ id: string; name: string; items: InspectionItem[] }>;
  reserves: Array<{
    id: string;
    text: string;
    photoUrls: string[];
    createdAt: string;
  }>;
}

export interface InspectionInput {
  generalComment: string;
  meters: { water: string; electricity: string };
  keys: Array<{ label: string; count: number }>;
  rooms: Array<{
    name: string;
    items: Array<{
      label: string;
      condition: ItemCondition;
      comment?: string;
      photoKeys: string[];
    }>;
  }>;
}

export interface InspectionGap {
  roomName: string;
  label: string;
  conditionIn: ItemCondition;
  conditionOut: ItemCondition;
  commentOut: string | null;
}

export const CONDITIONS: Array<{ value: ItemCondition; label: string }> = [
  { value: 'NEW', label: 'Neuf' },
  { value: 'GOOD', label: 'Bon' },
  { value: 'WORN', label: 'Usé' },
  { value: 'DAMAGED', label: 'Dégradé' },
  { value: 'MISSING', label: 'Manquant' },
];

export function conditionLabel(value: ItemCondition): string {
  return CONDITIONS.find((c) => c.value === value)?.label ?? value;
}

export function inspectionTitle(type: InspectionType): string {
  return type === 'CHECK_IN'
    ? 'État des lieux d’entrée'
    : 'État des lieux de sortie';
}

export function inspectionStatus(inspection: Inspection): {
  label: string;
  tone: 'success' | 'warning' | 'neutral';
} {
  if (inspection.tenantSignedAt) return { label: 'Signé', tone: 'success' };
  if (inspection.managerSignedAt) {
    return { label: 'Attend le locataire', tone: 'neutral' };
  }
  return { label: 'À terminer', tone: 'warning' };
}

export async function listInspections(leaseId: string): Promise<Inspection[]> {
  return apiFetch<Inspection[]>(`/leases/${leaseId}/inspections`);
}

export async function createInspection(
  leaseId: string,
  type: InspectionType,
): Promise<Inspection> {
  return apiFetch<Inspection>(`/leases/${leaseId}/inspections`, {
    method: 'POST',
    body: { type },
  });
}

export async function getInspection(id: string): Promise<Inspection> {
  return apiFetch<Inspection>(`/inspections/${id}`);
}

export async function saveInspection(
  id: string,
  input: InspectionInput,
): Promise<Inspection> {
  return apiFetch<Inspection>(`/inspections/${id}`, {
    method: 'PUT',
    body: input,
  });
}

export async function signInspection(id: string): Promise<Inspection> {
  return apiFetch<Inspection>(`/inspections/${id}/sign`, {
    method: 'POST',
    body: { asTenant: false },
  });
}

export async function uploadInspectionPhoto(
  id: string,
  file: File,
): Promise<{ key: string; url: string }> {
  const form = new FormData();
  form.append('file', file);
  return apiFetch<{ key: string; url: string }>(`/inspections/${id}/photos`, {
    method: 'POST',
    body: form,
  });
}

/** Ce qui s'est dégradé entre l'entrée et la sortie. */
export async function compareInspections(
  leaseId: string,
): Promise<InspectionGap[]> {
  return (
    await apiFetch<{ tally: InspectionGap[] }>(
      `/leases/${leaseId}/inspections-compare`,
    )
  ).tally;
}
