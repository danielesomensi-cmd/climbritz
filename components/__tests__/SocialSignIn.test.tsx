import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

const replace = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
const setActive = jest.fn();
let strategies: string[] = [];
jest.mock('@clerk/clerk-react', () => ({
  useClerk: () => ({
    setActive,
    __unstable__environment: { userSettings: { authenticatableSocialStrategies: strategies } },
  }),
  useSignIn: () => ({ isLoaded: true, signIn: {} }),
  useSignUp: () => ({ isLoaded: true, signUp: {} }),
}));
const signInWithProvider = jest.fn();
jest.mock('@/lib/auth/social-sign-in', () => ({
  ...jest.requireActual('@/lib/auth/social-sign-in'),
  signInWithProvider: (...a: unknown[]) => signInWithProvider(...a),
}));

import SocialSignIn from '../SocialSignIn';
import { rememberTypedPassword, takeTypedPassword } from '@/lib/auth/pending-password';

describe('SocialSignIn', () => {
  beforeEach(() => {
    strategies = ['oauth_google', 'oauth_apple'];
    replace.mockReset();
    setActive.mockReset().mockResolvedValue(undefined);
    signInWithProvider.mockReset().mockResolvedValue('sess_1');
  });

  it('renders nothing until a provider is enabled in Clerk', () => {
    strategies = [];
    const { container } = render(<SocialSignIn />);
    expect(container).toBeEmptyDOMElement();
  });

  it('activates the session and goes home', async () => {
    rememberTypedPassword('half-typed');
    render(<SocialSignIn />);
    fireEvent.click(screen.getByRole('button', { name: /continue with google/i }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    expect(signInWithProvider.mock.calls[0][0]).toBe('google');
    expect(setActive).toHaveBeenCalledWith({ session: 'sess_1' });
    // A password left in the form is not this account's password.
    expect(takeTypedPassword()).toBeNull();
  });

  it('stays quiet when the user closes the sheet', async () => {
    signInWithProvider.mockRejectedValue({ code: 'CANCELLED' });
    render(<SocialSignIn />);
    fireEvent.click(screen.getByRole('button', { name: /continue with apple/i }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /continue with apple/i })).toBeEnabled(),
    );
    expect(screen.queryByRole('alert')).toBeNull();
    expect(setActive).not.toHaveBeenCalled();
  });

  it('shows why it failed and lets the user retry', async () => {
    signInWithProvider.mockRejectedValue(new Error('Access denied'));
    render(<SocialSignIn />);
    fireEvent.click(screen.getByRole('button', { name: /continue with google/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Access denied');
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeEnabled();
  });
});
