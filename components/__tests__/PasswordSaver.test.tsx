import { fireEvent, render } from '@testing-library/react';

const savePassword = jest.fn();
let platform = 'ios';
jest.mock('@/lib/auth/native-auth', () => ({
  NativeAuth: { savePassword: (...a: unknown[]) => savePassword(...a) },
  getNativePlatform: () => platform,
}));
let pathname = '/sign-in';
jest.mock('next/navigation', () => ({ usePathname: () => pathname }));
const mockUseUser = jest.fn();
jest.mock('@clerk/clerk-react', () => ({ useUser: () => mockUseUser() }));

import PasswordSaver, { PASSWORD_DOMAIN } from '../PasswordSaver';
import { forgetTypedPassword, PENDING_PASSWORD_TTL_MS } from '@/lib/auth/pending-password';

const signedOut = { isSignedIn: false, user: null };
const signedIn = {
  isSignedIn: true,
  user: { primaryEmailAddress: { emailAddress: 'climber@example.com' } },
};

// Same tree as the app: the saver stays mounted, the Clerk field comes and goes.
const tree = (field: boolean) => (
  <>
    <PasswordSaver />
    {field && <input data-testid="pw" name="password" type="password" />}
    {field && <input data-testid="other" name="identifier" />}
  </>
);

describe('PasswordSaver', () => {
  beforeEach(() => {
    platform = 'ios';
    pathname = '/sign-in';
    forgetTypedPassword();
    savePassword.mockReset().mockResolvedValue(undefined);
    mockUseUser.mockReset().mockReturnValue(signedOut);
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => jest.restoreAllMocks());

  function typeThenSignIn(values: string[]) {
    const view = render(tree(true));
    for (const value of values) fireEvent.input(view.getByTestId('pw'), { target: { value } });
    mockUseUser.mockReturnValue(signedIn);
    pathname = '/';
    view.rerender(tree(false));
    return view;
  }

  it('asks iOS to save the last typed password once signed in', () => {
    const view = typeThenSignIn(['wrong-one', 'right-one']);
    expect(savePassword).toHaveBeenCalledTimes(1);
    expect(savePassword).toHaveBeenCalledWith({
      domain: PASSWORD_DOMAIN,
      username: 'climber@example.com',
      password: 'right-one',
    });
    view.rerender(tree(false));
    expect(savePassword).toHaveBeenCalledTimes(1);
  });

  it('never writes the password to web storage', () => {
    typeThenSignIn(['right-one']);
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('right-one');
  });

  it('survives a refused prompt', () => {
    savePassword.mockRejectedValue(new Error('cancelled'));
    expect(() => typeThenSignIn(['right-one'])).not.toThrow();
  });

  it('does nothing when no password was typed (session restored, Google, Apple)', () => {
    typeThenSignIn([]);
    expect(savePassword).not.toHaveBeenCalled();
  });

  it.each(['web', 'android'])('does nothing on %s', (p) => {
    platform = p;
    typeThenSignIn(['right-one']);
    expect(savePassword).not.toHaveBeenCalled();
  });

  it('forgets a password typed before leaving the sign-in screen', () => {
    const view = render(tree(true));
    fireEvent.input(view.getByTestId('pw'), { target: { value: 'abandoned' } });
    pathname = '/discover';
    view.rerender(tree(false));
    mockUseUser.mockReturnValue(signedIn);
    view.rerender(tree(false));
    expect(savePassword).not.toHaveBeenCalled();
  });

  it('forgets a password typed too long ago', () => {
    const now = Date.now();
    const clock = jest.spyOn(Date, 'now').mockReturnValue(now);
    const view = render(tree(true));
    fireEvent.input(view.getByTestId('pw'), { target: { value: 'old' } });
    clock.mockReturnValue(now + PENDING_PASSWORD_TTL_MS + 1);
    mockUseUser.mockReturnValue(signedIn);
    view.rerender(tree(true));
    expect(savePassword).not.toHaveBeenCalled();
  });
});
