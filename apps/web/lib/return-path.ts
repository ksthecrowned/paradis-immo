/** Page demandée avant la connexion. Une adresse externe est ignorée. */
export function safeReturnPath(
  value: string | null,
  fallback = '/auth/continue',
): string {
  if (!value || !/^\/[^/\\]/.test(value)) return fallback;
  return value;
}

const INVITATION_KEY = 'paradisImmo.invitation';

/** Garde le lien d'invitation pendant la création du compte par e-mail. */
export function rememberInvitation(token: string | null): void {
  try {
    if (token) window.localStorage.setItem(INVITATION_KEY, token);
    else window.localStorage.removeItem(INVITATION_KEY);
  } catch {
    // Stockage indisponible : la personne rouvrira le lien reçu.
  }
}

export function pendingInvitation(): string | null {
  try {
    return window.localStorage.getItem(INVITATION_KEY);
  } catch {
    return null;
  }
}
