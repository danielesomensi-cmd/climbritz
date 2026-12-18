// AUTH-GOOGLE — Google / Apple sign-in inside the iOS app, on top of clerk-js.
//
// Google: clerk-js starts the sign-in and the provider page runs in the system
// browser sheet. Clerk refuses a custom-scheme redirect for a browser client
// (`invalid_url_scheme`), so it ends on a page of the website that bounces to
// our scheme, which closes the sheet. The attempt belongs to the WebView's
// Clerk client, so re-reading it there returns the finished result.
// Apple: the native sheet gives an identity token, sent straight to Clerk.
// Both: an unknown email comes back `transferable` → create the account.

import type { useClerk, useSignIn, useSignUp } from '@clerk/clerk-react';
import { NativeAuth } from './native-auth';

export type SocialProvider = 'google' | 'apple';

type SignInResource = NonNullable<ReturnType<typeof useSignIn>['signIn']>;
type SignUpResource = NonNullable<ReturnType<typeof useSignUp>['signUp']>;

export const CALLBACK_SCHEME = 'app.climbritz';
/** public/app-callback.html on the live site → `app.climbritz://sso-callback`. */
export const REDIRECT_URL = 'https://climbritz.app/app-callback.html';

const STRATEGY: Record<SocialProvider, string> = {
  google: 'oauth_google',
  apple: 'oauth_apple',
};

/** Providers switched on in the Clerk dashboard. Read live, so the buttons show
 *  up without an app release the day a provider is enabled. clerk-js has no
 *  stable API for this; anything unexpected means "no buttons". */
export function enabledProviders(clerk: ReturnType<typeof useClerk>): SocialProvider[] {
  const env = (clerk as unknown as {
    __unstable__environment?: {
      userSettings?: { authenticatableSocialStrategies?: unknown };
    } | null;
  }).__unstable__environment;
  const strategies = env?.userSettings?.authenticatableSocialStrategies;
  if (!Array.isArray(strategies)) return [];
  return (['google', 'apple'] as const).filter((p) => strategies.includes(STRATEGY[p]));
}

async function runGoogle(signIn: SignInResource): Promise<SignInResource> {
  const attempt = await signIn.create({
    strategy: 'oauth_google',
    redirectUrl: REDIRECT_URL,
    actionCompleteRedirectUrl: REDIRECT_URL,
  });
  const target = attempt.firstFactorVerification.externalVerificationRedirectURL;
  if (!target) throw new Error('Google sign-in is not available right now.');
  await NativeAuth.openAuthSession({
    url: target.toString(),
    callbackScheme: CALLBACK_SCHEME,
  });
  return attempt.reload();
}

async function runApple(signIn: SignInResource): Promise<SignInResource> {
  const { identityToken } = await NativeAuth.signInWithApple();
  return signIn.create({ strategy: 'oauth_token_apple', token: identityToken });
}

/** Runs the whole flow and returns the Clerk session id to activate.
 *  Rejects with code `CANCELLED` when the user closes the sheet. */
export async function signInWithProvider(
  provider: SocialProvider,
  signIn: SignInResource,
  signUp: SignUpResource,
): Promise<string> {
  const attempt = provider === 'google' ? await runGoogle(signIn) : await runApple(signIn);

  if (attempt.status === 'complete' && attempt.createdSessionId) {
    return attempt.createdSessionId;
  }
  if (attempt.firstFactorVerification.status === 'transferable') {
    const created = await signUp.create({ transfer: true });
    if (created.status === 'complete' && created.createdSessionId) {
      return created.createdSessionId;
    }
  }
  const reason = attempt.firstFactorVerification.error;
  throw new Error(reason?.longMessage || reason?.message || 'Sign-in did not complete. Please try again.');
}
