'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@clerk/clerk-react';
import { currentAppPath, saveReturnTo } from '@/lib/auth/return-to';

// A019: client-side route gate.
//
// We deliberately do NOT use clerkMiddleware. Clerk's middleware needs a
// Next server runtime, which `output: 'export'` (Capacitor builds) does
// not provide — middleware would be silently dropped from the bundle and
// the entire app would become unprotected on Android/iOS. See Clerk
// issue #4647 (closed "not planned"):
// https://github.com/clerk/javascript/issues/4647
//
// Per-page useAuth() gating works on both Vercel and Capacitor, so we
// use it as the single protection mechanism for both. Backend JWT
// verification (deps.get_current_user_id) is the actual security
// boundary; this component is the UX glue.
//
// Guest mode: the app is usable without an account, so most pages pass
// `optional` — the guard then only waits for Clerk to hydrate (so a signed-in
// user's first API calls carry their JWT) and renders the page either way.
// Pages that are nothing but personal data (history, my problems, classify,
// videos, settings) keep the redirect; the screen they were opening is
// remembered so sign-in lands back on it (lib/auth/return-to.ts).
//
// Clerk-load fallback: clerk-js is fetched from the network, so on a weak
// gym signal `isLoaded` can stay false for a long time (or forever). A guest
// page must not sit on a spinner for that — after CLERK_LOAD_FALLBACK_MS it
// renders as a guest (pages treat an unloaded `isSignedIn` as signed-out and
// never call login-only endpoints). If Clerk hydrates later the page simply
// re-renders with the real state. Login-only pages keep waiting: they have
// nothing to show without an identity.
export const CLERK_LOAD_FALLBACK_MS = 4000;

interface AuthGuardProps {
  children: React.ReactNode;
  /** Render for signed-out users too (no redirect). */
  optional?: boolean;
}

export default function AuthGuard({ children, optional = false }: AuthGuardProps) {
  const router = useRouter();
  const { isLoaded, isSignedIn } = useAuth();

  // Remember the screen only when the visitor ARRIVED signed-out. If they were
  // signed in on this page and then signed out (UserButton, Delete account),
  // coming straight back here after the next sign-in would be wrong.
  const wasSignedIn = useRef(false);

  const [gaveUpWaiting, setGaveUpWaiting] = useState(false);
  useEffect(() => {
    if (!optional || isLoaded) return;
    const timer = setTimeout(() => setGaveUpWaiting(true), CLERK_LOAD_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [optional, isLoaded]);

  useEffect(() => {
    if (isLoaded && isSignedIn) wasSignedIn.current = true;
    if (!optional && isLoaded && !isSignedIn) {
      if (!wasSignedIn.current) saveReturnTo(currentAppPath());
      router.replace('/sign-in');
    }
  }, [optional, isLoaded, isSignedIn, router]);

  const waiting = optional ? !isLoaded && !gaveUpWaiting : !isLoaded || !isSignedIn;
  if (waiting) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  return <>{children}</>;
}
