/** Guest mode — /generate signed out: generate + light up work, the login-only
 *  name endpoint is skipped, Save shows the sign-in prompt and the generation
 *  survives the trip to /sign-in. */
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';

const mockUseAuth = jest.fn();
jest.mock('@clerk/clerk-react', () => ({
  useAuth: () => mockUseAuth(),
}));

const pushMock = jest.fn();
const replaceMock = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
  usePathname: () => '/generate',
}));

jest.mock('@/app/lib/api', () => {
  const actual = jest.requireActual('@/app/lib/api');
  return {
    ...actual,
    generateProblem: jest.fn(),
    saveMyClimb: jest.fn(),
    proposeName: jest.fn(),
  };
});

jest.mock('@/components/ClimbBoardView', () => ({
  __esModule: true,
  default: ({ holds }: { holds: unknown[] }) => <div data-testid="mock-board" data-count={holds.length} />,
  ROLE_COLORS: { start: '#000', middle: '#000', finish: '#000', foot_only: '#000' },
}));
jest.mock('@/components/ClimbBleControls', () => ({
  __esModule: true,
  default: () => <div data-testid="mock-ble" />,
}));
jest.mock('@/components/BottomNav', () => ({
  __esModule: true,
  default: () => <nav />,
}));

import GeneratePage from '../page';
import { generateProblem, proposeName, saveMyClimb } from '@/app/lib/api';
import { consumeReturnTo } from '@/lib/auth/return-to';
import { takePendingGeneration } from '../pending-storage';

const generateMock = generateProblem as jest.MockedFunction<typeof generateProblem>;
const saveMock = saveMyClimb as jest.MockedFunction<typeof saveMyClimb>;
const proposeNameMock = proposeName as jest.MockedFunction<typeof proposeName>;

const RESULT = {
  holds: [
    { placement_id: 1001, role: 'start' },
    { placement_id: 1002, role: 'middle' },
    { placement_id: 1003, role: 'middle' },
    { placement_id: 1004, role: 'finish' },
    { placement_id: 1005, role: 'foot_only' },
  ],
  meta: {
    seed_uuid: 'SEED-1',
    swapped_count: 2,
    filters: { angle: 45, grade_min: 16, grade_max: 20, moves: 'any' as const },
  },
};

async function generateAsGuest() {
  generateMock.mockResolvedValue(RESULT);
  render(<GeneratePage />);
  fireEvent.click(screen.getByTestId('generate-btn'));
  await waitFor(() => expect(screen.getByTestId('generate-result')).toBeInTheDocument());
}

describe('GeneratePage — signed out', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseAuth.mockReturnValue({ isLoaded: true, isSignedIn: false });
    window.sessionStorage.clear();
    window.history.replaceState({}, '', '/generate');
  });
  afterAll(() => window.history.replaceState({}, '', '/'));

  it('opens without a redirect and generates a problem with BLE controls', async () => {
    await generateAsGuest();
    expect(screen.getByTestId('mock-board')).toBeInTheDocument();
    expect(screen.getByTestId('mock-ble')).toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalled();
    expect(pushMock).not.toHaveBeenCalled();
  });

  it('names the problem locally — the login-only name endpoint is not called', async () => {
    await generateAsGuest();
    expect(proposeNameMock).not.toHaveBeenCalled();
    expect(screen.getByTestId('generated-name').textContent).toMatch(/\S+ \S+/);
  });

  it('Save shows the inline sign-in prompt instead of calling the API', async () => {
    await generateAsGuest();
    expect(screen.queryByTestId('generate-sign-in')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('save-btn'));
    expect(screen.getByTestId('generate-sign-in')).toBeInTheDocument();
    expect(saveMock).not.toHaveBeenCalled();
    expect(pushMock).not.toHaveBeenCalled(); // the user decides when to leave

    fireEvent.click(screen.getByTestId('generate-sign-in-action'));
    expect(pushMock).toHaveBeenCalledWith('/sign-in');
    expect(consumeReturnTo()).toBe('/generate');
  });

  it('keeps the generation across sign-in: restored on return, then saveable', async () => {
    await generateAsGuest();
    const name = screen.getByTestId('generated-name').textContent;
    fireEvent.click(screen.getByTestId('save-btn'));

    // Back from /sign-in, now with an account: a fresh mount of the page.
    mockUseAuth.mockReturnValue({ isLoaded: true, isSignedIn: true });
    saveMock.mockResolvedValue({
      uuid: 'NEW',
      name: name ?? 'x',
      description: null,
      frames: '',
      angle: 45,
      grade: null,
      difficulty: null,
      seed_climb_uuid: 'SEED-1',
      ascent_count: 0,
      created_at: '',
      updated_at: '',
    });
    document.body.innerHTML = '';
    render(<GeneratePage />);

    await waitFor(() => expect(screen.getByTestId('generate-result')).toBeInTheDocument());
    expect(generateMock).toHaveBeenCalledTimes(1); // restored, not re-rolled
    expect(screen.getByTestId('mock-board')).toHaveAttribute('data-count', '5');
    expect(screen.getByTestId('generated-name')).toHaveTextContent(name ?? '');
    expect(takePendingGeneration()).toBeNull(); // consumed once

    fireEvent.click(screen.getByTestId('save-btn'));
    await waitFor(() =>
      expect(saveMock).toHaveBeenCalledWith(
        expect.objectContaining({
          frames: 'p1001r12p1002r13p1003r13p1004r14p1005r15',
          angle: 45,
          seed_climb_uuid: 'SEED-1',
          name,
        }),
      ),
    );
  });
});
