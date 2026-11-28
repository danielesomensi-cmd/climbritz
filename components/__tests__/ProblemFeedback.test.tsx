import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

jest.mock('@/app/lib/api', () => ({
  sendGenerationFeedback: jest.fn(),
}));
const hapticMock = jest.fn();
jest.mock('@/lib/feedback/haptics', () => ({
  haptic: (...args: unknown[]) => hapticMock(...args),
}));

import ProblemFeedback from '../ProblemFeedback';
import { sendGenerationFeedback } from '@/app/lib/api';

const sendMock = sendGenerationFeedback as jest.MockedFunction<typeof sendGenerationFeedback>;

const ok = (over: Record<string, unknown> = {}) => ({
  generation_id: 'G1',
  rating: null,
  perceived_difficulty: null,
  ...over,
});

const pressed = (testid: string) => screen.getByTestId(testid).getAttribute('aria-pressed');

beforeEach(() => {
  sendMock.mockReset();
  hapticMock.mockReset();
  sendMock.mockResolvedValue(ok() as never);
});

describe('ProblemFeedback', () => {
  it('renders the question, both thumbs and the three difficulty chips, all unselected', () => {
    render(<ProblemFeedback generationId="G1" />);
    expect(screen.getByText('How is this problem?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Good problem' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bad problem' })).toBeInTheDocument();
    for (const id of ['feedback-up', 'feedback-down', 'feedback-too_easy', 'feedback-right', 'feedback-too_hard']) {
      expect(pressed(id)).toBe('false');
    }
    expect(screen.getByText('About right')).toBeInTheDocument();
    expect(screen.getByTestId('feedback-error')).toBeEmptyDOMElement();
  });

  it('accepts a custom question and prefilled answers', () => {
    render(
      <ProblemFeedback
        generationId="G1"
        question="How did it climb?"
        initialRating="down"
        initialPerceivedDifficulty="right"
      />,
    );
    expect(screen.getByText('How did it climb?')).toBeInTheDocument();
    expect(pressed('feedback-down')).toBe('true');
    expect(pressed('feedback-right')).toBe('true');
  });

  it('a tap is optimistic, sends only that key, and fires a haptic', () => {
    sendMock.mockReturnValue(new Promise(() => {})); // never resolves
    render(<ProblemFeedback generationId="G1" />);
    fireEvent.click(screen.getByTestId('feedback-up'));
    expect(pressed('feedback-up')).toBe('true');
    expect(sendMock).toHaveBeenCalledWith('G1', { rating: 'up' });
    expect(hapticMock).toHaveBeenCalledWith('light');
  });

  it('thumbs are exclusive; the difficulty answer is independent', () => {
    render(<ProblemFeedback generationId="G1" />);
    fireEvent.click(screen.getByTestId('feedback-up'));
    fireEvent.click(screen.getByTestId('feedback-too_easy'));
    fireEvent.click(screen.getByTestId('feedback-down'));
    expect(pressed('feedback-up')).toBe('false');
    expect(pressed('feedback-down')).toBe('true');
    expect(pressed('feedback-too_easy')).toBe('true');
    expect(sendMock).toHaveBeenNthCalledWith(2, 'G1', { perceived_difficulty: 'too_easy' });
    expect(sendMock).toHaveBeenNthCalledWith(3, 'G1', { rating: 'down' });
  });

  it('tapping the active option again clears it with an explicit null', () => {
    render(<ProblemFeedback generationId="G1" initialPerceivedDifficulty="too_hard" />);
    fireEvent.click(screen.getByTestId('feedback-too_hard'));
    expect(pressed('feedback-too_hard')).toBe('false');
    expect(sendMock).toHaveBeenCalledWith('G1', { perceived_difficulty: null });
  });

  it('says "Saved" once the server confirms, and not before', async () => {
    let resolve: (v: never) => void = () => {};
    sendMock.mockReturnValue(new Promise((r) => { resolve = r; }));
    render(<ProblemFeedback generationId="G1" />);
    fireEvent.click(screen.getByTestId('feedback-up'));
    expect(screen.getByTestId('feedback-error')).toHaveTextContent('');
    resolve({ generation_id: "G1", rating: "up", perceived_difficulty: null } as never);
    await waitFor(() =>
      expect(screen.getByTestId('feedback-error')).toHaveTextContent('Saved'),
    );
    expect(screen.getByTestId('feedback-error')).toHaveAttribute('data-status', 'saved');
  });

  it('a failed write reverts the tap and says so inline', async () => {
    sendMock.mockRejectedValue(new Error('offline'));
    render(<ProblemFeedback generationId="G1" initialRating="down" />);
    fireEvent.click(screen.getByTestId('feedback-up'));
    expect(pressed('feedback-up')).toBe('true');
    await waitFor(() =>
      expect(screen.getByTestId('feedback-error')).toHaveTextContent('Couldn’t save feedback'),
    );
    // Back to what the server last had.
    expect(pressed('feedback-up')).toBe('false');
    expect(pressed('feedback-down')).toBe('true');
  });

  it('the error clears on the next tap, and a later failure reverts to the last CONFIRMED answer', async () => {
    sendMock.mockResolvedValueOnce(ok({ rating: 'up' }) as never);
    render(<ProblemFeedback generationId="G1" />);
    fireEvent.click(screen.getByTestId('feedback-up'));
    await act(async () => {});

    sendMock.mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(screen.getByTestId('feedback-down'));
    await waitFor(() => expect(screen.getByTestId('feedback-error')).not.toBeEmptyDOMElement());
    expect(pressed('feedback-up')).toBe('true');

    fireEvent.click(screen.getByTestId('feedback-right'));
    expect(screen.getByTestId('feedback-error')).toBeEmptyDOMElement();
  });

  it('a slow failure never overwrites a newer tap on the same question', async () => {
    let rejectFirst: (e: Error) => void = () => {};
    sendMock.mockReturnValueOnce(
      new Promise((_, reject) => {
        rejectFirst = reject;
      }) as never,
    );
    render(<ProblemFeedback generationId="G1" />);
    fireEvent.click(screen.getByTestId('feedback-up'));
    fireEvent.click(screen.getByTestId('feedback-down')); // newer tap, resolves fine
    await act(async () => {
      rejectFirst(new Error('late'));
    });
    expect(pressed('feedback-down')).toBe('true');
    // The newer tap was stored, so the line reports that — never the stale failure.
    expect(screen.getByTestId('feedback-error')).not.toHaveTextContent('Couldn’t save');
  });

  it('switching to another generation resets to that generation’s answers', () => {
    const { rerender } = render(<ProblemFeedback generationId="G1" />);
    fireEvent.click(screen.getByTestId('feedback-up'));
    expect(pressed('feedback-up')).toBe('true');
    rerender(<ProblemFeedback generationId="G2" initialPerceivedDifficulty="too_easy" />);
    expect(pressed('feedback-up')).toBe('false');
    expect(pressed('feedback-too_easy')).toBe('true');
    fireEvent.click(screen.getByTestId('feedback-down'));
    expect(sendMock).toHaveBeenLastCalledWith('G2', { rating: 'down' });
  });

  it('a failure from the previous generation is ignored after switching', async () => {
    let rejectFirst: (e: Error) => void = () => {};
    sendMock.mockReturnValueOnce(
      new Promise((_, reject) => {
        rejectFirst = reject;
      }) as never,
    );
    const { rerender } = render(<ProblemFeedback generationId="G1" />);
    fireEvent.click(screen.getByTestId('feedback-up'));
    rerender(<ProblemFeedback generationId="G2" />);
    await act(async () => {
      rejectFirst(new Error('late'));
    });
    expect(screen.getByTestId('feedback-error')).toBeEmptyDOMElement();
  });
});
