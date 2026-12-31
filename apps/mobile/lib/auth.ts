import AsyncStorage from '@react-native-async-storage/async-storage';
// Spec 14 (P0) — les tokens sont des secrets : stockage chiffré natif (Keychain
// sur iOS / Keystore sur Android), pas d'AsyncStorage en clair. Le profil user
// (non sensible) reste en AsyncStorage.
import * as SecureStore from 'expo-secure-store';
import { getApiUrl } from './config';

const ACCESS_KEY = 'paradisImmo.accessToken';
const REFRESH_KEY = 'paradisImmo.refreshToken';
const USER_KEY = 'paradisImmo.user';

/** Deduplicate concurrent refresh calls (token rotation is single-use). */
let refreshInFlight: Promise<string | null> | null = null;
/** Bumped on logout/clear so an in-flight refresh cannot rewrite tokens. */
let sessionEpoch = 0;

/** Why the local session was wiped — drives whether the UI redirects to login. */
export type SessionEndReason = 'logout' | 'expired';

type SessionEndListener = (reason: SessionEndReason) => void;

const sessionEndListeners = new Set<SessionEndListener>();

/** Subscribe to session wipes (logout or expired refresh). Returns unsubscribe. */
export function onSessionEnd(listener: SessionEndListener): () => void {
  sessionEndListeners.add(listener);
  return () => {
    sessionEndListeners.delete(listener);
  };
}

function emitSessionEnd(reason: SessionEndReason): void {
  for (const listener of sessionEndListeners) {
    try {
      listener(reason);
    } catch {
      // Listener errors must not break logout / refresh.
    }
  }
}

export type AuthUser = {
  id: string;
  phone: string;
  name: string | null;
  email?: string | null;
  roles: string[];
  seekerIntent?: 'RENT' | 'BUY' | 'VISIT' | 'ALL_OPTIONS' | null;
  seekerExperience?: 'FIRST_TIME' | 'RETURNING' | 'PRO' | null;
  budgetMinXaf?: number | null;
  budgetMaxXaf?: number | null;
  preferredQuartierIds?: string[];
  seekerSetupCompletedAt?: string | null;
};

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
};

type TokenEnvelope = {
  accessToken?: string;
  refreshToken?: string;
  user?: AuthUser;
  data?: {
    accessToken?: string;
    refreshToken?: string;
    user?: AuthUser;
  };
};

function unwrapTokens(
  body: TokenEnvelope,
  fallbackUser?: AuthUser | null,
): AuthTokens | null {
  const accessToken = body.accessToken ?? body.data?.accessToken;
  const refreshToken = body.refreshToken ?? body.data?.refreshToken;
  const user = body.user ?? body.data?.user ?? fallbackUser ?? undefined;
  if (!accessToken || !refreshToken || !user?.id) return null;
  return {
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      phone: user.phone,
      name: user.name ?? null,
      email: user.email ?? fallbackUser?.email ?? null,
      roles: user.roles ?? fallbackUser?.roles ?? [],
    },
  };
}

export async function saveTokens(tokens: AuthTokens): Promise<void> {
  // Tokens → SecureStore (chiffré). Profil user non sensible → AsyncStorage.
  await Promise.all([
    SecureStore.setItemAsync(ACCESS_KEY, tokens.accessToken),
    SecureStore.setItemAsync(REFRESH_KEY, tokens.refreshToken),
    AsyncStorage.setItem(USER_KEY, JSON.stringify(tokens.user)),
  ]);
  // Nettoyage des éventuels anciens tokens en clair (migration depuis
  // AsyncStorage des versions < spec 14).
  await AsyncStorage.multiRemove([ACCESS_KEY, REFRESH_KEY]).catch(
    () => undefined,
  );
}

export async function getAccessToken(): Promise<string | null> {
  const fromSecure = await SecureStore.getItemAsync(ACCESS_KEY);
  if (fromSecure) return fromSecure;
  // Migration à chaud : token resté en AsyncStorage (ancienne version).
  const legacy = await AsyncStorage.getItem(ACCESS_KEY);
  if (legacy) {
    await SecureStore.setItemAsync(ACCESS_KEY, legacy).catch(() => undefined);
    await AsyncStorage.removeItem(ACCESS_KEY).catch(() => undefined);
  }
  return legacy;
}

export async function getRefreshToken(): Promise<string | null> {
  const fromSecure = await SecureStore.getItemAsync(REFRESH_KEY);
  if (fromSecure) return fromSecure;
  const legacy = await AsyncStorage.getItem(REFRESH_KEY);
  if (legacy) {
    await SecureStore.setItemAsync(REFRESH_KEY, legacy).catch(() => undefined);
    await AsyncStorage.removeItem(REFRESH_KEY).catch(() => undefined);
  }
  return legacy;
}

export async function getStoredUser(): Promise<AuthUser | null> {
  const raw = await AsyncStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export async function updateStoredUser(
  patch: Partial<Pick<AuthUser, 'name' | 'email'>>,
): Promise<AuthUser | null> {
  const user = await getStoredUser();
  if (!user) return null;
  const next: AuthUser = {
    ...user,
    name: patch.name !== undefined ? patch.name : user.name,
    email: patch.email !== undefined ? patch.email : (user.email ?? null),
  };
  await AsyncStorage.setItem(USER_KEY, JSON.stringify(next));
  return next;
}

export async function isAuthenticated(): Promise<boolean> {
  const token = await getAccessToken();
  return Boolean(token);
}

export async function clearSession(
  reason: SessionEndReason = 'expired',
): Promise<void> {
  sessionEpoch += 1;
  refreshInFlight = null;
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_KEY).catch(() => undefined),
    SecureStore.deleteItemAsync(REFRESH_KEY).catch(() => undefined),
    AsyncStorage.multiRemove([ACCESS_KEY, REFRESH_KEY, USER_KEY]),
  ]);
  emitSessionEnd(reason);
}

export async function logout(): Promise<void> {
  // Best-effort unregister of this device BEFORE wiping the session:
  // the endpoint is authenticated (spec 14).
  try {
    const { unregisterPushDeviceFromApi } = await import('@/lib/notifications');
    await unregisterPushDeviceFromApi();
  } catch {
    // Non-fatal; the registration will be overclaimed by the next account.
  }
  await clearSession('logout');
}

export type OtpPurpose = 'LOGIN' | 'REGISTER';

function nestErrorMessage(
  body: { message?: string | string[] | { message?: string } } | null,
  fallback: string,
): string {
  if (!body || typeof body !== 'object') return fallback;
  const raw = body.message;
  if (typeof raw === 'string' && raw.trim()) return raw;
  if (Array.isArray(raw) && typeof raw[0] === 'string') return raw[0];
  if (
    raw &&
    typeof raw === 'object' &&
    !Array.isArray(raw) &&
    typeof raw.message === 'string'
  ) {
    return raw.message;
  }
  return fallback;
}

export async function requestOtp(
  phone: string,
  purpose: OtpPurpose,
): Promise<void> {
  const res = await fetch(`${getApiUrl()}/auth/otp/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ phone, purpose }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      message?: string | string[] | { message?: string };
    } | null;
    throw new Error(
      nestErrorMessage(body, 'Impossible d\'envoyer le code'),
    );
  }
}

export async function verifyOtp(
  phone: string,
  code: string,
  purpose: OtpPurpose,
): Promise<AuthTokens> {
  const res = await fetch(`${getApiUrl()}/auth/otp/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ phone, code, purpose }),
  });
  const body = (await res.json().catch(() => null)) as
    | TokenEnvelope
    | { message?: string | string[] | { message?: string } }
    | null;
  if (!res.ok) {
    throw new Error(
      nestErrorMessage(
        body as { message?: string | string[] | { message?: string } } | null,
        'Code invalide',
      ),
    );
  }
  const tokens = unwrapTokens(body as TokenEnvelope);
  if (!tokens) throw new Error('Réponse auth invalide');
  await saveTokens(tokens);
  return tokens;
}

export async function refreshSession(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  const epoch = sessionEpoch;
  refreshInFlight = (async (): Promise<string | null> => {
    const refreshToken = await getRefreshToken();
    if (!refreshToken) {
      // Access token present but refresh missing → treat as expired session.
      if (await getAccessToken()) await clearSession('expired');
      return null;
    }

    try {
      const res = await fetch(`${getApiUrl()}/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ refreshToken }),
      });
      const body = (await res.json().catch(() => null)) as TokenEnvelope | null;
      if (!res.ok || !body) {
        await clearSession('expired');
        return null;
      }

      if (epoch !== sessionEpoch) return null;

      const stored = await getStoredUser();
      const tokens = unwrapTokens(body, stored);
      if (!tokens) {
        await clearSession('expired');
        return null;
      }
      if (epoch !== sessionEpoch) return null;
      await saveTokens(tokens);
      return tokens.accessToken;
    } catch {
      // Network error — keep session; caller may retry later
      return null;
    }
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}
