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
    expect(screen.getByTestId('grade-summary')).toHaveTextContent(/two for a range/);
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
