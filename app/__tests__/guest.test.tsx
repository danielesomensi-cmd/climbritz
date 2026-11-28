/** Guest mode — home signed out: same tiles, no redirect, a Sign in / Create
 *  account entry instead of the avatar + settings gear. */
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

jest.mock('@clerk/clerk-react', () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: false }),
  UserButton: () => <div data-testid="user-button" />,
}));

const replaceMock = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: replaceMock, push: jest.fn() }),
  usePathname: () => '/',
}));

import Home from '../page';
import { RETURN_TO_KEY, saveReturnTo } from '@/lib/auth/return-to';

describe('Home — signed out', () => {
  beforeEach(() => {
    replaceMock.mockClear();
    window.sessionStorage.clear();
  });

  it('renders every tile without redirecting to /sign-in', () => {
    render(<Home />);
    for (const label of ['AI Create', 'Discover', 'Play', 'Deadpoint', 'History', 'Classify', 'Video Analysis']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it('shows Sign in + Create account where the avatar sits', () => {
    render(<Home />);
    expect(screen.getByTestId('home-sign-in-link')).toHaveAttribute('href', '/sign-in');
    expect(screen.getByTestId('home-sign-up-link')).toHaveAttribute('href', '/sign-up');
    expect(screen.queryByTestId('user-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('home-settings-link')).not.toBeInTheDocument();
  });

  it('signing in from home clears any stale return target (lands on home)', () => {
    saveReturnTo('/generate');
    render(<Home />);
    fireEvent.click(screen.getByTestId('home-sign-in-link'));
    expect(window.sessionStorage.getItem(RETURN_TO_KEY)).toBeNull();
  });

  it('shows no price or payment copy', () => {
    const { container } = render(<Home />);
    expect(container.textContent).not.toMatch(/€|price|subscri|premium|coming soon/i);
  });
});
