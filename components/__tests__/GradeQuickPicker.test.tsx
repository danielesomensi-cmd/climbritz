import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import GradeQuickPicker from '../GradeQuickPicker';
import { GRADES } from '@/app/lib/grades';

describe('GradeQuickPicker', () => {
  it('renders Any plus one chip per grade, Any selected when nothing is picked', () => {
    render(<GradeQuickPicker onChange={() => {}} />);
    expect(screen.getByTestId('grade-any')).toHaveAttribute('aria-pressed', 'true');
    for (const g of GRADES) {
      const chip = screen.getByTestId(`grade-chip-${g.difficulty}`);
      expect(chip).toHaveTextContent(g.font);
      expect(chip).toHaveTextContent(g.v);
      expect(chip).toHaveAttribute('aria-pressed', 'false');
    }
    expect(screen.getByTestId('grade-summary')).toHaveTextContent('Tap 1 grade, or 2 for a range');
  });

  it('first tap emits a single grade', () => {
    const onChange = jest.fn();
    render(<GradeQuickPicker onChange={onChange} />);
    fireEvent.click(screen.getByTestId('grade-chip-19'));
    expect(onChange).toHaveBeenCalledWith({ gradeMin: 19, gradeMax: 19 });
  });

  it('second tap emits a range', () => {
    const onChange = jest.fn();
    render(<GradeQuickPicker gradeMin={19} gradeMax={19} onChange={onChange} />);
    expect(screen.getByTestId('grade-summary')).toHaveTextContent('6b+ · tap another for a range');
    fireEvent.click(screen.getByTestId('grade-chip-22'));
    expect(onChange).toHaveBeenCalledWith({ gradeMin: 19, gradeMax: 22 });
  });

  it('highlights every grade inside the range and shows its label', () => {
    render(<GradeQuickPicker gradeMin={19} gradeMax={21} onChange={() => {}} />);
    expect(screen.getByTestId('grade-any')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('grade-chip-18')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('grade-chip-19')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('grade-chip-20')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('grade-chip-21')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('grade-chip-22')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('grade-summary')).toHaveTextContent('6b+–6c+');
  });

  it('Any clears the grade', () => {
    const onChange = jest.fn();
    render(<GradeQuickPicker gradeMin={16} gradeMax={20} onChange={onChange} />);
    fireEvent.click(screen.getByTestId('grade-any'));
    expect(onChange).toHaveBeenCalledWith({ gradeMin: undefined, gradeMax: undefined });
  });

  it('tapping the single picked grade again clears it', () => {
    const onChange = jest.fn();
    render(<GradeQuickPicker gradeMin={16} gradeMax={16} onChange={onChange} />);
    fireEvent.click(screen.getByTestId('grade-chip-16'));
    expect(onChange).toHaveBeenCalledWith({ gradeMin: undefined, gradeMax: undefined });
  });

  it('every chip keeps the 44px minimum tap target', () => {
    render(<GradeQuickPicker onChange={() => {}} />);
    expect(screen.getByTestId('grade-chip-10').className).toMatch(/min-h-\[44px\]/);
    expect(screen.getByTestId('grade-any').className).toMatch(/min-h-\[44px\]/);
  });
});

describe('GradeQuickPicker — My grade', () => {
  it('no My grade button unless the page passes one (guests)', () => {
    render(<GradeQuickPicker onChange={() => {}} />);
    expect(screen.queryByTestId('grade-mine')).not.toBeInTheDocument();
  });

  it('calls onPick and reflects the active state', () => {
    const onPick = jest.fn();
    const { rerender } = render(
      <GradeQuickPicker onChange={() => {}} myGrade={{ onPick, loading: false, active: false }} />,
    );
    const btn = screen.getByTestId('grade-mine');
    expect(btn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(btn);
    expect(onPick).toHaveBeenCalledTimes(1);
    rerender(
      <GradeQuickPicker
        gradeMin={17}
        gradeMax={20}
        onChange={() => {}}
        myGrade={{ onPick, loading: false, active: true }}
      />,
    );
    expect(screen.getByTestId('grade-mine')).toHaveAttribute('aria-pressed', 'true');
  });

  it('is disabled while loading', () => {
    render(
      <GradeQuickPicker onChange={() => {}} myGrade={{ onPick: () => {}, loading: true, active: false }} />,
    );
    expect(screen.getByTestId('grade-mine')).toBeDisabled();
  });

  it('a note replaces the hint', () => {
    render(<GradeQuickPicker onChange={() => {}} note="Log a few sends to get your grade" />);
    expect(screen.getByTestId('grade-summary')).toHaveTextContent('Log a few sends to get your grade');
  });
});

describe('GradeQuickPicker — reveal', () => {
  const origLeft = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetLeft');
  const origWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth');
  beforeAll(() => {
    // Fake layout: grade chip with difficulty d sits at x = d * 60, 52 wide.
    Object.defineProperty(HTMLElement.prototype, 'offsetLeft', {
      configurable: true,
      get() {
        const d = (this as HTMLElement).getAttribute('data-difficulty');
        return d ? Number(d) * 60 : 0;
      },
    });
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get() {
        return 52;
      },
    });
  });
  afterAll(() => {
    if (origLeft) Object.defineProperty(HTMLElement.prototype, 'offsetLeft', origLeft);
    if (origWidth) Object.defineProperty(HTMLElement.prototype, 'offsetWidth', origWidth);
  });

  function trackScroll(strip: HTMLElement) {
    let value = 0;
    Object.defineProperty(strip, 'clientWidth', { configurable: true, get: () => 300 });
    Object.defineProperty(strip, 'scrollLeft', {
      configurable: true,
      get: () => value,
      set: (v: number) => {
        value = v;
      },
    });
    return () => value;
  }

  it('a bumped revealKey centres the whole picked range', () => {
    const { rerender } = render(<GradeQuickPicker onChange={() => {}} revealKey={0} />);
    const scroll = trackScroll(screen.getByTestId('grade-strip'));
    rerender(<GradeQuickPicker gradeMin={20} gradeMax={23} onChange={() => {}} revealKey={1} />);
    // mid of 20*60 .. 23*60+52, minus half the 300px viewport
    expect(scroll()).toBe((20 * 60 + 23 * 60 + 52) / 2 - 150);
  });

  it('a tap-driven grade change (same revealKey) never moves the strip', () => {
    const { rerender } = render(<GradeQuickPicker onChange={() => {}} revealKey={0} />);
    const strip = screen.getByTestId('grade-strip');
    const scroll = trackScroll(strip);
    strip.scrollLeft = 123;
    rerender(<GradeQuickPicker gradeMin={20} gradeMax={23} onChange={() => {}} revealKey={0} />);
    expect(scroll()).toBe(123);
  });
});
