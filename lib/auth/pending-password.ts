// AUTH-GOOGLE — the password just typed in the Clerk form, held in memory only
// until the sign-in succeeds, so the app can hand it to the iOS password
// manager. Never written to storage, never logged, dropped after one read, on
// a social sign-in, and after 10 minutes.

export const PENDING_PASSWORD_TTL_MS = 10 * 60 * 1000;

let pending: { value: string; at: number } | null = null;

export function rememberTypedPassword(value: string): void {
  pending = value ? { value, at: Date.now() } : null;
}

export function forgetTypedPassword(): void {
  pending = null;
}

/** Returns the typed password once, then forgets it. */
export function takeTypedPassword(): string | null {
  const current = pending;
  pending = null;
  if (!current || Date.now() - current.at > PENDING_PASSWORD_TTL_MS) return null;
  return current.value;
}
