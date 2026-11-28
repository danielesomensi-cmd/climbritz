import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

const replaceMock = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: replaceMock, push: jest.fn() }),
}));

const mockUseAuth = jest.fn();
jest.mock('@clerk/clerk-react', () => ({
  useAuth: () => mockUseAuth(),
}));

import AuthGuard from '../AuthGuard';
import { consumeReturnTo } from '@/lib/auth/return-to';

describe('AuthGuard (A019)', () => {
  beforeEach(() => {
    replaceMock.mockClear();
    mockUseAuth.mockReset();
    window.sessionStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  it('renders a spinner while Clerk is loading', () => {
    mockUseAuth.mockReturnValue({ isLoaded: false, isSignedIn: false });
    render(
      <AuthGuard>
        <div data-testid="protected">secret</div>
      </AuthGuard>,
    );
    expect(screen.queryByTestId('protected')).not.toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it('redirects to /sign-in when loaded but not signed in', async () => {
    mockUseAuth.mockReturnValue({ isLoaded: true, isSignedIn: false });
    render(
      <AuthGuard>
        <div data-testid="protected">secret</div>
      </AuthGuard>,
    );

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith('/sign-in');
    });
    expect(screen.queryByTestId('protected')).not.toBeInTheDocument();
  });

  it('remembers the gated screen so sign-in can return to it', async () => {
    window.history.replaceState({}, '', '/history?range=30d');
    mockUseAuth.mockReturnValue({ isLoaded: true, isSignedIn: false });
    render(
      <AuthGuard>
        <div />
      </AuthGuard>,
    );
    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/sign-in'));
    expect(consumeReturnTo()).toBe('/history?range=30d');
  });

  it('does not remember the screen when the user signs out while on it', async () => {
    window.history.replaceState({}, '', '/settings');
    mockUseAuth.mockReturnValue({ isLoaded: true, isSignedIn: true });
    const { rerender } = render(
      <AuthGuard>
        <div />
      </AuthGuard>,
    );
    mockUseAuth.mockReturnValue({ isLoaded: true, isSignedIn: false });
    rerender(
      <AuthGuard>
        <div />
      </AuthGuard>,
    );
    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/sign-in'));
    expect(consumeReturnTo()).toBeNull();
  });

  describe('optional (guest mode)', () => {
    it('renders children for a signed-out visitor, with no redirect', () => {
      mockUseAuth.mockReturnValue({ isLoaded: true, isSignedIn: false });
      render(
        <AuthGuard optional>
          <div data-testid="open">hello</div>
        </AuthGuard>,
      );
      expect(screen.getByTestId('open')).toBeInTheDocument();
      expect(replaceMock).not.toHaveBeenCalled();
      expect(consumeReturnTo()).toBeNull();
    });

    it('still waits for Clerk to hydrate, so a signed-in user’s first calls carry the JWT', () => {
      mockUseAuth.mockReturnValue({ isLoaded: false, isSignedIn: undefined });
      render(
        <AuthGuard optional>
          <div data-testid="open">hello</div>
        </AuthGuard>,
      );
      expect(screen.queryByTestId('open')).not.toBeInTheDocument();
      expect(replaceMock).not.toHaveBeenCalled();
    });
  });

  it('renders children when signed in', () => {
    mockUseAuth.mockReturnValue({ isLoaded: true, isSignedIn: true });
    render(
      <AuthGuard>
        <div data-testid="protected">secret</div>
      </AuthGuard>,
    );
    expect(screen.getByTestId('protected')).toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalled();
  });
});
