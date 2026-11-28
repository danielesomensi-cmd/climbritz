/** Guest mode — /create signed out: painting works, Save shows the sign-in
 *  prompt and the painted holds are written back to the hand-off draft. */
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';

jest.mock('@clerk/clerk-react', () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: false }),
}));

const pushMock = jest.fn();
const replaceMock = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
  usePathname: () => '/create',
}));

jest.mock('@/app/lib/api', () => {
  const actual = jest.requireActual('@/app/lib/api');
  return { ...actual, saveMyClimb: jest.fn(), patchMyClimb: jest.fn() };
});

jest.mock('@/components/BoardMap', () => ({
  __esModule: true,
  default: ({ onHoldClick }: { onHoldClick?: (p: unknown) => void }) => (
    <div data-testid="mock-board">
      {[
        { placement_id: 1001, set_id: 1 },
        { placement_id: 1002, set_id: 1 },
        { placement_id: 2001, set_id: 20 },
      ].map((p) => (
        <button key={p.placement_id} data-testid={`hold-${p.placement_id}`} onClick={() => onHoldClick?.(p)} />
      ))}
    </div>
  ),
}));
jest.mock('@/components/BleProvider', () => ({
  useBle: () => ({ status: 'disconnected', sendLEDs: jest.fn() }),
}));
jest.mock('@/components/BottomNav', () => ({
  __esModule: true,
  default: () => <nav />,
}));

import CreatePage from '../page';
import { saveMyClimb } from '@/app/lib/api';
import { loadCreateDraft } from '../draft-storage';
import { consumeReturnTo } from '@/lib/auth/return-to';

const saveMock = saveMyClimb as jest.MockedFunction<typeof saveMyClimb>;

function paint(holdId: number, role: string) {
  fireEvent.click(screen.getByTestId(`palette-${role}`));
  fireEvent.click(screen.getByTestId(`hold-${holdId}`));
}

describe('CreatePage — signed out', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.sessionStorage.clear();
    window.history.replaceState({}, '', '/create');
  });
  afterAll(() => window.history.replaceState({}, '', '/'));

  it('opens the editor without a redirect', () => {
    render(<CreatePage />);
    expect(screen.getByTestId('editor-save')).toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it('Save shows the sign-in prompt, calls no API and keeps the painted holds', () => {
    render(<CreatePage />);
    paint(1001, 'start');
    paint(1002, 'finish');
    paint(2001, 'foot_only');
    fireEvent.change(screen.getByTestId('editor-name'), { target: { value: 'Guest Line' } });
    fireEvent.click(screen.getByTestId('editor-save'));

    expect(screen.getByTestId('editor-sign-in')).toBeInTheDocument();
    expect(saveMock).not.toHaveBeenCalled();
    expect(pushMock).not.toHaveBeenCalled();

    const draft = loadCreateDraft();
    expect(draft?.name).toBe('Guest Line');
    expect(draft?.holds).toEqual([
      { placement_id: 1001, role: 'start' },
      { placement_id: 1002, role: 'finish' },
      { placement_id: 2001, role: 'foot_only' },
    ]);

    fireEvent.click(screen.getByTestId('editor-sign-in-action'));
    expect(pushMock).toHaveBeenCalledWith('/sign-in');
    expect(consumeReturnTo()).toBe('/create');
  });
});
