import { apiFetch, ApiError } from '@/lib/api';

export interface StaySettings {
  baseNightlyRate: string;
  weekendNightlyRate: string | null;
  weeklyDiscount: string | null;
  monthlyDiscount: string | null;
  cleaningFee: string;
  baseGuests: number;
  maxGuests: number;
  extraGuestFee: string;
  minNights: number;
  maxNights: number;
  advanceNoticeHours: number;
  instantBook: boolean;
  cancellationPolicy: string;
  depositMode: string;
  depositAmount: string;
  checkInFrom: string;
  checkOutBefore: string;
  houseRules: string | null;
  arrivalInstructions: string | null;
  serviceFeeRate: string;
}

export interface SeasonalRate {
  id: string;
  startDate: string;
  endDate: string;
  nightlyRate: string;
  minNights: number | null;
  label: string | null;
}

/** `null` : ce bien n'a pas encore de réglages. */
export async function getStaySettings(
  propertyId: string,
): Promise<StaySettings | null> {
  try {
    return await apiFetch<StaySettings>(
      `/properties/${propertyId}/stay-settings`,
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

export async function saveStaySettings(
  propertyId: string,
  input: Record<string, unknown>,
): Promise<StaySettings> {
  return apiFetch<StaySettings>(`/properties/${propertyId}/stay-settings`, {
    method: 'PUT',
    body: input,
  });
}

export async function listSeasonalRates(
  propertyId: string,
): Promise<SeasonalRate[]> {
  return apiFetch<SeasonalRate[]>(`/properties/${propertyId}/seasonal-rates`);
}

export async function createSeasonalRate(
  propertyId: string,
  input: {
    startDate: string;
    endDate: string;
    nightlyRate: number;
    label?: string;
  },
): Promise<SeasonalRate> {
  return apiFetch<SeasonalRate>(`/properties/${propertyId}/seasonal-rates`, {
    method: 'POST',
    body: input,
  });
}

export async function deleteSeasonalRate(
  propertyId: string,
  rateId: string,
): Promise<void> {
  await apiFetch(`/properties/${propertyId}/seasonal-rates/${rateId}`, {
    method: 'DELETE',
  });
}
