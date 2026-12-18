'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useUser } from '@clerk/clerk-react';
import { NativeAuth, getNativePlatform } from '@/lib/auth/native-auth';
import {
  forgetTypedPassword,
  rememberTypedPassword,
  takeTypedPassword,
} from '@/lib/auth/pending-password';
import { isAuthPath } from '@/lib/auth/return-to';

// Domain of the `webcredentials:` entitlement and of the AASA file on the site.
// The same entry then works in Safari on climbritz.app.
export const PASSWORD_DOMAIN = 'climbritz.app';

// AUTH-GOOGLE — asks iOS to save the password after a successful email +
// password sign-in / sign-up. WKWebView shows no "Save password?" by itself,
// which is why people had to retype it every time the session expired.
// iOS shows its own prompt and the user decides. Renders nothing.
export default function PasswordSaver() {
  const pathname = usePathname();
  const onAuthPage = isAuthPath(pathname);
  const { isSignedIn, user } = useUser();
  const email = isSignedIn ? user?.primaryEmailAddress?.emailAddress : undefined;

  // The Clerk widget owns its inputs, so listen at the document.
  useEffect(() => {
    if (!onAuthPage || getNativePlatform() !== 'ios') return;
    const onInput = (event: Event) => {
      const field = event.target;
      if (field instanceof HTMLInputElement && field.name === 'password') {
        rememberTypedPassword(field.value);
      }
    };
    document.addEventListener('input', onInput, true);
    return () => document.removeEventListener('input', onInput, true);
  }, [onAuthPage]);

  useEffect(() => {
    if (!email) return;
    const password = takeTypedPassword();
    if (!password || getNativePlatform() !== 'ios') return;
    // "Not now" and "already saved" both reject: nothing to tell the user.
    NativeAuth.savePassword({ domain: PASSWORD_DOMAIN, username: email, password }).catch(() => {});
  }, [email]);

  // Left the auth screens without signing in (e.g. "Continue without an account").
  useEffect(() => {
    if (!onAuthPage && !isSignedIn) forgetTypedPassword();
  }, [onAuthPage, isSignedIn]);

  return null;
}
