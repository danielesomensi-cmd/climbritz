// Guest mode — where to land after sign-in.
//
// The app is usable signed-out; an account is only asked for at a save action
// (log, project, My Problems…) or on a login-only page. Before sending the user
// to /sign-in we remember the in-app path they were on, and once Clerk reports
// them signed in `components/ReturnToRedirect.tsx` takes them back there.
//
// sessionStorage on purpose: it survives the SPA hops (and the hard redirect in
// app/lib/api.ts) of a sign-in, but not a new app launch — a stale target must
// never hijack a later session. A short TTL covers the "started signing in,
// gave up, signed in much later" case inside one long-lived WebView.

export const RETURN_TO_KEY = 'climbritz:auth:return-to';
export const RETURN_TO_TTL_MS = 15 * 60 * 1000;

const AUTH_PATHS = ['/sign-in', '/sign-up', '/login'];

/** True when `pathname` is one of the auth screens (with or without the
 *  trailing slash / .html a static export may add). */
export function isAuthPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const clean = pathname.replace(/\.html$/, '').replace(/\/+$/, '') || '/';
  return AUTH_PATHS.includes(clean);
}

/** Accept only a same-origin, in-app path: a single leading "/", never "//"
 *  or "/\" (protocol-relative → open redirect), no scheme, no control
 *  characters, and never an auth screen. Returns the path or `null`. */
export function sanitizeReturnTo(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (value.length === 0 || value.length > 512) return null;
  if (value[0] !== '/') return null;
  if (value[1] === '/' || value[1] === '\\') return null;
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return null;
  const pathname = value.split(/[?#]/, 1)[0];
  if (isAuthPath(pathname)) return null;
  return value;
}

/** Path + query of the current screen (hash dropped — Clerk's widgets use it). */
export function currentAppPath(): string {
  if (typeof window === 'undefined') return '/';
  return `${window.location.pathname}${window.location.search}`;
}

/** Remember where to return after sign-in. Invalid targets clear the slot, so
 *  an older target never survives a newer (rejected) one. Never throws. */
export function saveReturnTo(path: string | null | undefined): void {
  if (typeof window === 'undefined') return;
  try {
    const safe = sanitizeReturnTo(path);
    if (!safe || safe === '/') {
      // "/" is where Clerk lands anyway — nothing to remember.
      window.sessionStorage.removeItem(RETURN_TO_KEY);
      return;
    }
    window.sessionStorage.setItem(
      RETURN_TO_KEY,
      JSON.stringify({ path: safe, at: Date.now() }),
    );
  } catch {
    // Storage disabled — the user just lands on home after sign-in.
  }
}

/** Read and clear the stored target. `null` when absent, expired or invalid
 *  (re-validated on read: storage is not a trusted source). Never throws. */
export function consumeReturnTo(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(RETURN_TO_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(RETURN_TO_KEY);
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const { path, at } = parsed as { path?: unknown; at?: unknown };
    if (typeof at !== 'number' || Date.now() - at > RETURN_TO_TTL_MS || at > Date.now() + 1000) {
      return null;
    }
    return sanitizeReturnTo(path);
  } catch {
    return null;
  }
}
