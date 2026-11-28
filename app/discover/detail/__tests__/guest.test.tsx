/** Guest mode — /discover/detail signed out: the climb renders, the login-only
 *  user-climb call is never made, and LogSection is told there is no account. */
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

jest.mock('@clerk/clerk-react', () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: false }),
}));

const replaceMock = jest.fn();
const pushMock = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
  useSearchParams: () => new URLSearchParams('id=uuid-test&angle=40'),
  usePathname: () => '/discover/detail',
}));

jest.mock('@/app/lib/api', () => {
  const actual = jest.requireActual('@/app/lib/api');
  return { ...actual, getClimbDetail: jest.fn(), getUserClimb: jest.fn() };
});

jest.mock('@/components/ClimbBoardView', () => ({
  __esModule: true,
  default: () => <div data-testid="mock-board" />,
  ROLE_COLORS: { start: '#000', middle: '#000', finish: '#000', foot_only: '#000' },
}));
jest.mock('@/components/ClimbBleControls', () => ({
  __esModule: true,
  default: () => <div data-testid="mock-ble" />,
}));
const logSectionProps = jest.fn();
jest.mock('@/components/LogSection', () => ({
  __esModule: true,
  default: (props: { signedIn?: boolean }) => {
    logSectionProps(props);
    return <div data-testid="mock-logsection" />;
  },
}));
jest.mock('@/components/BleProvider', () => ({
  useBle: () => ({ status: 'idle', sendLEDs: jest.fn() }),
}));
jest.mock('@/components/BottomNav', () => ({
  __esModule: true,
  default: () => <nav />,
}));

import ClimbDetailPage from '../page';
import { getClimbDetail, getUserClimb } from '@/app/lib/api';

const getClimbDetailMock = getClimbDetail as jest.MockedFunction<typeof getClimbDetail>;
const getUserClimbMock = getUserClimb as jest.MockedFunction<typeof getUserClimb>;

describe('ClimbDetailPage — signed out', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getClimbDetailMock.mockResolvedValue({
      uuid: 'uuid-test',
      name: 'Open Climb',
      setter: 'tester',
      description: '',
      is_nomatch: false,
      holds: [],
      stats: [
        { angle: 40, grade: '6a/V3', difficulty: 16, ascensionist_count: 100, quality_average: 2.5 },
      ],
    });
  });

  it('renders the climb with BLE controls and no redirect', async () => {
    render(<ClimbDetailPage />);
    await waitFor(() => expect(screen.getByTestId('climb-name')).toHaveTextContent('Open Climb'));
    expect(screen.getByTestId('mock-ble')).toBeInTheDocument();
    expect(screen.getByTestId('mock-board')).toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalled();
    expect(pushMock).not.toHaveBeenCalled();
  });

  it('never calls the login-only user-climb endpoint', async () => {
    render(<ClimbDetailPage />);
    await waitFor(() => expect(screen.getByTestId('mock-logsection')).toBeInTheDocument());
    expect(getUserClimbMock).not.toHaveBeenCalled();
  });

  it('passes signedIn=false to LogSection (taps show the sign-in prompt)', async () => {
    render(<ClimbDetailPage />);
    await waitFor(() => expect(logSectionProps).toHaveBeenCalled());
    expect(logSectionProps.mock.calls.at(-1)?.[0].signedIn).toBe(false);
  });
});
