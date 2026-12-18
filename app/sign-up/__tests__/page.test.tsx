import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

jest.mock('@clerk/clerk-react', () => ({
  SignUp: () => <div data-testid="clerk-sign-up" />,
}));

let platform = 'web';
jest.mock('@/lib/auth/native-auth', () => ({ getNativePlatform: () => platform }));
jest.mock('@/components/SocialSignIn', () => ({
  __esModule: true,
  default: () => <div data-testid="social-sign-in" />,
}));

import SignUpPage from '../page';

describe('Sign-up page', () => {
  it('renders the Clerk widget with the password rules stated up front', () => {
    render(<SignUpPage />);
    expect(screen.getByTestId('clerk-sign-up')).toBeInTheDocument();
    expect(screen.getByText(/at least 8 characters/i)).toBeInTheDocument();
    expect(screen.getByText(/common passwords/i)).toBeInTheDocument();
    expect(screen.getByText(/6-digit code/i)).toBeInTheDocument();
  });

  it('offers Google / Apple in the iOS app only', () => {
    const web = render(<SignUpPage />);
    expect(screen.queryByTestId('social-sign-in')).toBeNull();
    web.unmount();
    platform = 'ios';
    render(<SignUpPage />);
    expect(screen.getByTestId('social-sign-in')).toBeInTheDocument();
  });
});
