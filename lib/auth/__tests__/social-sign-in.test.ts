import { readFileSync } from 'fs';
import { join } from 'path';

const openAuthSession = jest.fn();
const signInWithApple = jest.fn();
jest.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => 'ios' },
  registerPlugin: () => ({
    openAuthSession: (...a: unknown[]) => openAuthSession(...a),
    signInWithApple: (...a: unknown[]) => signInWithApple(...a),
  }),
}));

import { CALLBACK_SCHEME, REDIRECT_URL, enabledProviders, signInWithProvider } from '../social-sign-in';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const GOOGLE = new URL('https://accounts.google.com/o/oauth2/auth?x=1');

function attempt(after: object) {
  const reload = jest.fn().mockResolvedValue(after);
  return { firstFactorVerification: { externalVerificationRedirectURL: GOOGLE }, reload };
}
const complete = { status: 'complete', createdSessionId: 'sess_1', firstFactorVerification: {} };
const transferable = {
  status: 'needs_identifier',
  createdSessionId: null,
  firstFactorVerification: { status: 'transferable' },
};

describe('signInWithProvider', () => {
  beforeEach(() => {
    openAuthSession.mockReset().mockResolvedValue(undefined);
    signInWithApple.mockReset().mockResolvedValue({ identityToken: 'apple.jwt' });
  });

  it('opens the Google page in the system sheet and returns the session', async () => {
    const started = attempt(complete);
    const signIn = { create: jest.fn().mockResolvedValue(started) };
    await expect(signInWithProvider('google', signIn as Any, {} as Any)).resolves.toBe('sess_1');
    expect(signIn.create).toHaveBeenCalledWith({
      strategy: 'oauth_google',
      redirectUrl: REDIRECT_URL,
      actionCompleteRedirectUrl: REDIRECT_URL,
    });
    expect(openAuthSession).toHaveBeenCalledWith({
      url: GOOGLE.toString(),
      callbackScheme: CALLBACK_SCHEME,
    });
    expect(started.reload).toHaveBeenCalledTimes(1);
  });

  it.each(['google', 'apple'] as const)('creates the account for a new %s user', async (provider) => {
    const signIn = {
      create: jest.fn().mockResolvedValue(provider === 'google' ? attempt(transferable) : transferable),
    };
    const signUp = {
      create: jest.fn().mockResolvedValue({ status: 'complete', createdSessionId: 'sess_new' }),
    };
    await expect(signInWithProvider(provider, signIn as Any, signUp as Any)).resolves.toBe('sess_new');
    expect(signUp.create).toHaveBeenCalledWith({ transfer: true });
  });

  it('sends the Apple identity token to Clerk', async () => {
    const signIn = { create: jest.fn().mockResolvedValue(complete) };
    await expect(signInWithProvider('apple', signIn as Any, {} as Any)).resolves.toBe('sess_1');
    expect(signIn.create).toHaveBeenCalledWith({ strategy: 'oauth_token_apple', token: 'apple.jwt' });
    expect(openAuthSession).not.toHaveBeenCalled();
  });

  it('surfaces the provider error when nothing completed', async () => {
    const failed = {
      status: 'needs_identifier',
      firstFactorVerification: { status: 'failed', error: { longMessage: 'Access denied' } },
    };
    await expect(
      signInWithProvider('google', { create: jest.fn().mockResolvedValue(attempt(failed)) } as Any, {} as Any),
    ).rejects.toThrow('Access denied');
  });

  it('lets a cancelled sheet through with its code', async () => {
    openAuthSession.mockRejectedValue({ code: 'CANCELLED' });
    await expect(
      signInWithProvider('google', { create: jest.fn().mockResolvedValue(attempt(complete)) } as Any, {} as Any),
    ).rejects.toMatchObject({ code: 'CANCELLED' });
  });
});

it('the callback page on the site returns to the scheme the sheet waits for', () => {
  const file = new URL(REDIRECT_URL).pathname;
  const html = readFileSync(join(process.cwd(), 'public', file), 'utf8');
  expect(html).toContain(`window.location.replace('${CALLBACK_SCHEME}://`);
});

describe('enabledProviders', () => {
  const clerk = (strategies: unknown) =>
    ({ __unstable__environment: { userSettings: { authenticatableSocialStrategies: strategies } } }) as Any;

  it('follows the Clerk dashboard, Google first', () => {
    expect(enabledProviders(clerk(['oauth_apple', 'oauth_github', 'oauth_google']))).toEqual(['google', 'apple']);
    expect(enabledProviders(clerk([]))).toEqual([]);
  });

  it('shows nothing when the environment is missing or odd', () => {
    expect(enabledProviders({} as Any)).toEqual([]);
    expect(enabledProviders(clerk('oauth_google'))).toEqual([]);
  });
});
