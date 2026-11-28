import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

const pushMock = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: jest.fn() }),
}));

import SignInPrompt from '../SignInPrompt';
import { consumeReturnTo } from '@/lib/auth/return-to';

describe('SignInPrompt (guest mode)', () => {
  beforeEach(() => {
    pushMock.mockClear();
    window.sessionStorage.clear();
    window.history.replaceState({}, '', '/discover/detail?id=abc&angle=40');
  });
  afterAll(() => {
    window.history.replaceState({}, '', '/');
  });

  it('goes to /sign-in by SPA navigation and remembers the current screen', () => {
    render(<SignInPrompt message="Sign in to log this climb." />);
    expect(screen.getByText('Sign in to log this climb.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('sign-in-prompt-action'));
    expect(pushMock).toHaveBeenCalledWith('/sign-in');
    expect(consumeReturnTo()).toBe('/discover/detail?id=abc&angle=40');
  });

  it('honours an explicit returnTo', () => {
    render(<SignInPrompt returnTo="/generate" />);
    fireEvent.click(screen.getByTestId('sign-in-prompt-action'));
    expect(consumeReturnTo()).toBe('/generate');
  });

  it('"Not now" dismisses without navigating', () => {
    const onDismiss = jest.fn();
    render(<SignInPrompt onDismiss={onDismiss} />);
    fireEvent.click(screen.getByTestId('sign-in-prompt-dismiss'));
    expect(onDismiss).toHaveBeenCalled();
    expect(pushMock).not.toHaveBeenCalled();
  });

  it('mentions no price or payment', () => {
    const { container } = render(<SignInPrompt />);
    expect(container.textContent).not.toMatch(/€|\$|price|pay|subscri|premium/i);
  });
});
