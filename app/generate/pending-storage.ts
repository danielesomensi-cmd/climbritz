// Guest mode — keep the generation a signed-out user wanted to save across the
// trip to /sign-in. The generator is ephemeral (nothing is persisted server
// side), so without this the problem would be gone by the time they come back
// with an account. sessionStorage hand-off, same idiom as create/draft-storage.

import type { GenerateResponse } from '@/app/lib/api';

export interface PendingGeneration {
  result: GenerateResponse;
  name: string | null;
  timestamp: number;
}

const KEY = 'climbritz:generate:pending';
const MAX_AGE_MS = 60 * 60 * 1000; // 1 hour — a hand-off, not a store

const ROLES = ['start', 'middle', 'finish', 'foot_only'];

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined';
}

export function savePendingGeneration(result: GenerateResponse, name: string | null): void {
  if (!isBrowser()) return;
  try {
    const payload: PendingGeneration = { result, name, timestamp: Date.now() };
    window.sessionStorage.setItem(KEY, JSON.stringify(payload));
  } catch {
    // Quota/private mode — the user just generates again after signing in.
  }
}

export function clearPendingGeneration(): void {
  if (!isBrowser()) return;
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}

/** Read and clear the pending generation. `null` when absent, stale or malformed. */
export function takePendingGeneration(): PendingGeneration | null {
  if (!isBrowser()) return null;
  let raw: string | null;
  try {
    raw = window.sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  clearPendingGeneration();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isPendingGeneration(parsed)) return null;
    if (Date.now() - parsed.timestamp > MAX_AGE_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

function isPendingGeneration(x: unknown): x is PendingGeneration {
  if (!x || typeof x !== 'object') return false;
  const o = x as Record<string, unknown>;
  if (typeof o.timestamp !== 'number') return false;
  if (o.name !== null && typeof o.name !== 'string') return false;
  const result = o.result as Record<string, unknown> | null | undefined;
  if (!result || typeof result !== 'object') return false;
  if (!Array.isArray(result.holds) || result.holds.length === 0) return false;
  const holdsOk = (result.holds as unknown[]).every((h) => {
    if (!h || typeof h !== 'object') return false;
    const hold = h as Record<string, unknown>;
    return typeof hold.placement_id === 'number' && typeof hold.role === 'string' && ROLES.includes(hold.role);
  });
  if (!holdsOk) return false;
  const meta = result.meta as Record<string, unknown> | null | undefined;
  if (!meta || typeof meta !== 'object') return false;
  const filters = meta.filters as Record<string, unknown> | null | undefined;
  return !!filters && typeof filters === 'object' && typeof filters.angle === 'number';
}
