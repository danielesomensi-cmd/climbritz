'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useClerk, useSignIn, useSignUp } from '@clerk/clerk-react';
import { PRESSABLE_CLASSES } from '@/components/ui/pressable';
import { isAuthCancelled } from '@/lib/auth/native-auth';
import { forgetTypedPassword } from '@/lib/auth/pending-password';
import {
  enabledProviders,
  signInWithProvider,
  type SocialProvider,
} from '@/lib/auth/social-sign-in';

const LABEL: Record<SocialProvider, string> = {
  google: 'Continue with Google',
  apple: 'Continue with Apple',
};

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

function AppleLogo() {
  return (
    <svg viewBox="0 0 384 512" className="h-5 w-5" aria-hidden="true" fill="currentColor">
      <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
    </svg>
  );
}

// AUTH-GOOGLE — Google / Apple buttons for the iOS app, above the Clerk widget
// on /sign-in and /sign-up. Rendered only there: on the web Clerk's own Google
// button works, and its in-widget buttons are hidden in the app because their
// redirect cannot leave the WebView. Shows only what is enabled in Clerk.
export default function SocialSignIn() {
  const clerk = useClerk();
  const router = useRouter();
  const { isLoaded: signInLoaded, signIn } = useSignIn();
  const { isLoaded: signUpLoaded, signUp } = useSignUp();
  const [busy, setBusy] = useState<SocialProvider | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!signInLoaded || !signUpLoaded) return null;
  const providers = enabledProviders(clerk);
  if (providers.length === 0) return null;

  async function start(provider: SocialProvider) {
    if (busy || !signIn || !signUp) return;
    setBusy(provider);
    setError(null);
    forgetTypedPassword();
    try {
      const session = await signInWithProvider(provider, signIn, signUp);
      await clerk.setActive({ session });
      // Same landing as the widget; ReturnToRedirect then restores the screen.
      router.replace('/');
    } catch (e) {
      if (!isAuthCancelled(e)) {
        setError(e instanceof Error && e.message ? e.message : 'Sign-in failed. Please try again.');
      }
      setBusy(null);
    }
  }

  return (
    <div data-testid="social-sign-in" className="mb-4 w-full max-w-[25rem] space-y-3">
      {providers.map((provider) => (
        <button
          key={provider}
          type="button"
          data-testid={`social-${provider}`}
          disabled={busy !== null}
          aria-busy={busy === provider || undefined}
          onClick={() => start(provider)}
          className={[
            'flex w-full min-h-[48px] items-center justify-center gap-3 rounded-card px-4 text-base font-semibold',
            'bg-white text-black disabled:opacity-60',
            PRESSABLE_CLASSES,
          ].join(' ')}
        >
          {provider === 'google' ? <GoogleLogo /> : <AppleLogo />}
          {busy === provider ? 'Signing in…' : LABEL[provider]}
        </button>
      ))}
      {error && (
        <p role="alert" className="text-center text-sm text-feedback-error">
          {error}
        </p>
      )}
      <p className="text-center text-xs text-zinc-400">or use your email</p>
    </div>
  );
}
