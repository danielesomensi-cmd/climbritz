/** Guest mode — a signed-out visitor taps a log button: inline sign-in prompt,
 *  no API call, no redirect. */
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

const pushMock = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: jest.fn() }),
}));

const createLogMock = jest.fn();
const getUserClimbMock = jest.fn();
const patchProjectMock = jest.fn();
jest.mock('@/app/lib/api', () => ({
  ApiError: class ApiError extends Error {},
  createLog: (...a: unknown[]) => createLogMock(...a),
  getUserClimb: (...a: unknown[]) => getUserClimbMock(...a),
  patchUserClimbProject: (...a: unknown[]) => patchProjectMock(...a),
  deleteLog: jest.fn(),
  patchLog: jest.fn(),
}));
jest.mock('@/lib/feedback/haptics', () => ({ haptic: jest.fn() }));

import LogSection from '../LogSection';

describe('LogSection — signed out', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.sessionStorage.clear();
  });

  const renderGuest = () =>
    render(
      <LogSection climbUuid="uuid-1" angle={40} detail={null} onMutated={jest.fn()} signedIn={false} />,
    );

  it('shows the buttons but no prompt until one is tapped', () => {
    renderGuest();
    expect(screen.getByTestId('log-btn-flash')).toBeEnabled();
    expect(screen.queryByTestId('log-sign-in')).not.toBeInTheDocument();
  });

  it.each(['flash', 'send', 'attempt', 'project'])(
    'tapping %s shows "Sign in to save" and calls no API',
    (btn) => {
      renderGuest();
      fireEvent.click(screen.getByTestId(`log-btn-${btn}`));
      expect(screen.getByTestId('log-sign-in')).toBeInTheDocument();
      expect(screen.getByTestId('log-sign-in-action')).toHaveTextContent('Sign in to save');
      expect(createLogMock).not.toHaveBeenCalled();
      expect(patchProjectMock).not.toHaveBeenCalled();
      expect(getUserClimbMock).not.toHaveBeenCalled();
      expect(pushMock).not.toHaveBeenCalled(); // never a redirect mid-use
    },
  );

  it('the prompt button goes to /sign-in; "Not now" hides it', () => {
    renderGuest();
    fireEvent.click(screen.getByTestId('log-btn-send'));
    fireEvent.click(screen.getByTestId('log-sign-in-dismiss'));
    expect(screen.queryByTestId('log-sign-in')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('log-btn-send'));
    fireEvent.click(screen.getByTestId('log-sign-in-action'));
    expect(pushMock).toHaveBeenCalledWith('/sign-in');
  });
});
