'use client';

import { ClerkProvider } from '@clerk/clerk-react';
import { useRouter } from 'next/navigation';
import PasswordSaver from './PasswordSaver';
import RememberEmail from './RememberEmail';
import ReturnToRedirect from './ReturnToRedirect';

// A019: client-only ClerkProvider for static-export builds.
//
// We can't use ClerkProvider from @clerk/nextjs because it transitively
// references server-actions.js and keyless-actions.js, which Next refuses
// to include in `output: 'export'` builds. The @clerk/clerk-react variant
// is purely client-side and its component API (useAuth, SignIn, SignUp,
// UserButton) is identical, so all consumers continue to work unchanged.
//
// We also wire routerPush/routerReplace to next/navigation so Clerk's
// internal redirects (after sign-in, after sign-up) keep using SPA-style
// navigation instead of full page reloads.
// B-AUTH-PERSIST: the iOS WebView origin is `capacitor://app.climbritz.app`
// (WKWebView reserves https, see docs/CLERK_CAPACITOR_AUTH.md). clerk-js only
// navigates to http(s) URLs by default and silently rewrites anything else to
// "/" ("capacitor:" is not a valid protocol) — on iOS that sent the "Sign up"
// link straight back to /sign-in, so nobody could register from the app.
// Android (https origin) and the web are unaffected by this list.
export const CLERK_ALLOWED_REDIRECT_PROTOCOLS = ['capacitor:'];

// With `capacitor:` allowed, clerk-js hands the router the URL minus its
// origin. The post-sign-in target on iOS is `capacitor://app.climbritz.app`
// with NO trailing slash (a non-http URL may have an empty path), so the router
// receives "" — and `router.push("")` stays on /sign-in with a blank widget.
// Normalise to an absolute in-app path before handing it to Next.
export function toAppPath(url: string): string {
  if (!url) return '/';
  return url.startsWith('/') ? url : `/${url}`;
}

export default function ClerkSpaProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

  if (!publishableKey) {
    throw new Error(
      'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is not set. Copy it from your '
      + 'Clerk dashboard into .env.local (see .env.example).',
    );
  }

  // @clerk/clerk-react does NOT auto-read NEXT_PUBLIC_CLERK_*_FORCE_REDIRECT_URL
  // env vars (that's a @clerk/nextjs feature). Pass them explicitly so the
  // post-signin landing target is configurable from Vercel env without a
  // rebuild from source. Force > Fallback in Clerk's redirect priority, so
  // when these env vars are present they win over the props below.
  const signInForceRedirectUrl =
    process.env.NEXT_PUBLIC_CLERK_SIGN_IN_FORCE_REDIRECT_URL || undefined;
  const signUpForceRedirectUrl =
    process.env.NEXT_PUBLIC_CLERK_SIGN_UP_FORCE_REDIRECT_URL || undefined;

  return (
    <ClerkProvider
      publishableKey={publishableKey}
      routerPush={(url) => router.push(toAppPath(url))}
      routerReplace={(url) => router.replace(toAppPath(url))}
      signInUrl={process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL || '/sign-in'}
      signUpUrl={process.env.NEXT_PUBLIC_CLERK_SIGN_UP_URL || '/sign-up'}
      signInForceRedirectUrl={signInForceRedirectUrl}
      signUpForceRedirectUrl={signUpForceRedirectUrl}
      signInFallbackRedirectUrl="/"
      signUpFallbackRedirectUrl="/"
      allowedRedirectProtocols={CLERK_ALLOWED_REDIRECT_PROTOCOLS}
    >
      <RememberEmail />
      <PasswordSaver />
      <ReturnToRedirect />
      {children}
    </ClerkProvider>
  );
}
