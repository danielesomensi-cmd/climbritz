import { render } from '@testing-library/react';

const replaceMock = jest.fn();
let pathname = '/';
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: replaceMock, push: jest.fn() }),
  usePathname: () => pathname,
}));

const mockUseAuth = jest.fn();
jest.mock('@clerk/clerk-react', () => ({
  useAuth: () => mockUseAuth(),
}));

import ReturnToRedirect from '../ReturnToRedirect';
import { RETURN_TO_KEY, saveReturnTo } from '@/lib/auth/return-to';

describe('ReturnToRedirect (guest mode)', () => {
  beforeEach(() => {
    replaceMock.mockClear();
    mockUseAuth.mockReset();
    window.sessionStorage.clear();
    pathname = '/';
  });

  it('after sign-in, replaces the route with the remembered screen', () => {
    saveReturnTo('/discover/detail?id=abc&angle=40');
    mockUseAuth.mockReturnValue({ isLoaded: true, isSignedIn: true });
    render(<ReturnToRedirect />);
    expect(replaceMock).toHaveBeenCalledWith('/discover/detail?id=abc&angle=40');
    expect(window.sessionStorage.getItem(RETURN_TO_KEY)).toBeNull();
  });

  it('does nothing while signed out (the target is kept for later)', () => {
    saveReturnTo('/generate');
    mockUseAuth.mockReturnValue({ isLoaded: true, isSignedIn: false });
    render(<ReturnToRedirect />);
    expect(replaceMock).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem(RETURN_TO_KEY)).not.toBeNull();
  });

  it('waits until Clerk has left /sign-in, so it never races Clerk’s own redirect', () => {
    saveReturnTo('/generate');
    pathname = '/sign-in';
    mockUseAuth.mockReturnValue({ isLoaded: true, isSignedIn: true });
    const { rerender } = render(<ReturnToRedirect />);
    expect(replaceMock).not.toHaveBeenCalled();

    pathname = '/';
    rerender(<ReturnToRedirect />);
    expect(replaceMock).toHaveBeenCalledWith('/generate');
  });

  it('never navigates to a tampered external target', () => {
    window.sessionStorage.setItem(
      RETURN_TO_KEY,
      JSON.stringify({ path: '//evil.example', at: Date.now() }),
    );
    mockUseAuth.mockReturnValue({ isLoaded: true, isSignedIn: true });
    render(<ReturnToRedirect />);
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it('stays put with nothing remembered', () => {
    mockUseAuth.mockReturnValue({ isLoaded: true, isSignedIn: true });
    render(<ReturnToRedirect />);
    expect(replaceMock).not.toHaveBeenCalled();
  });
});
