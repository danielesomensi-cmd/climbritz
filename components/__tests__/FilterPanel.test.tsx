import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import FilterPanel, { countActiveFilters, type Filters } from '../FilterPanel';

const DEFAULT: Filters = { sort: 'popularity' };

describe('FilterPanel', () => {
  it('renders nothing when expanded=false', () => {
    render(<FilterPanel value={DEFAULT} onChange={() => {}} expanded={false} />);
    expect(screen.queryByTestId('filter-panel')).not.toBeInTheDocument();
    expect(screen.queryByTestId('filter-benchmark')).not.toBeInTheDocument();
  });

  it('renders its content when expanded=true', () => {
    render(<FilterPanel value={DEFAULT} onChange={() => {}} expanded={true} />);
    expect(screen.getByTestId('filter-panel')).toBeInTheDocument();
    expect(screen.getByTestId('filter-benchmark')).toBeInTheDocument();
  });

  it('no longer carries the grade selects (grade lives in the Discover strip)', () => {
    render(<FilterPanel value={DEFAULT} onChange={() => {}} expanded={true} />);
    expect(screen.queryByTestId('filter-grade-min')).not.toBeInTheDocument();
    expect(screen.queryByTestId('filter-grade-max')).not.toBeInTheDocument();
  });

  it('toggles ascent preset on click', () => {
    const onChange = jest.fn();
    render(<FilterPanel value={DEFAULT} onChange={onChange} expanded={true} />);
    fireEvent.click(screen.getByTestId('filter-ascents-100+'));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ minAscents: 100 }));
  });

  // B037 — Kilter quality is a 0–3 scale; the Min stars filter caps at 3
  // (4★/5★ were dead filters). The chips now run 1–3 only.
  it('toggles min quality filter (click to set, click again to clear)', () => {
    const onChange = jest.fn();
    const { rerender } = render(
      <FilterPanel value={DEFAULT} onChange={onChange} expanded={true} />,
    );
    fireEvent.click(screen.getByTestId('filter-quality-3'));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ minQuality: 3 }));

    rerender(
      <FilterPanel
        value={{ ...DEFAULT, minQuality: 3 }}
        onChange={onChange}
        expanded={true}
      />,
    );
    fireEvent.click(screen.getByTestId('filter-quality-3'));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ minQuality: undefined }),
    );
  });

  // B037 — the dead 4★ and 5★ chips must not render anymore.
  it('caps the Min stars scale at 3 (no 4★/5★ chips)', () => {
    render(<FilterPanel value={DEFAULT} onChange={jest.fn()} expanded={true} />);
    expect(screen.getByTestId('filter-quality-3')).toBeInTheDocument();
    expect(screen.queryByTestId('filter-quality-4')).not.toBeInTheDocument();
    expect(screen.queryByTestId('filter-quality-5')).not.toBeInTheDocument();
  });

  it('emits all four sort options', () => {
    const onChange = jest.fn();
    render(<FilterPanel value={DEFAULT} onChange={onChange} expanded={true} />);
    for (const sort of ['popularity', 'quality', 'grade_asc', 'grade_desc'] as const) {
      fireEvent.click(screen.getByTestId(`filter-sort-${sort}`));
      expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ sort }));
    }
  });

  it('does not render grip-type chips or a "Coming soon" label', () => {
    render(<FilterPanel value={DEFAULT} onChange={() => {}} expanded={true} />);
    expect(screen.queryByTestId('filter-grip-Jug')).not.toBeInTheDocument();
    expect(screen.queryByText(/grip type/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/coming soon/i)).not.toBeInTheDocument();
  });

  it('reset clears all filters and resets sort to popularity', () => {
    const onChange = jest.fn();
    render(
      <FilterPanel
        value={{ sort: 'quality', gradeMin: 18, minAscents: 100 }}
        onChange={onChange}
        expanded={true}
      />,
    );
    fireEvent.click(screen.getByTestId('filter-reset'));
    expect(onChange).toHaveBeenCalledWith({
      sort: 'popularity',
      gradeMin: undefined,
      gradeMax: undefined,
      minAscents: undefined,
      minQuality: undefined,
      moves: 'any',
      // A022 — reset clears the benchmark toggle.
      benchmark: false,
      // A029 — reset clears the "no matching" toggle.
      nomatch: false,
      // A030 — reset clears the My Problems toggle.
      myProblems: false,
      // A021.4 — reset also clears the new chip filters back to 'all'.
      doneFilter: 'all',
      projectFilter: 'all',
    });
  });

  // ── A022: benchmark toggle ───────────────────────────────────────────────

  it('renders the Benchmarks toggle', () => {
    render(<FilterPanel value={DEFAULT} onChange={() => {}} expanded={true} />);
    expect(screen.getByTestId('filter-benchmark')).toHaveTextContent('Benchmarks only');
  });

  it('toggle is inactive by default (no benchmark on the value object)', () => {
    render(<FilterPanel value={DEFAULT} onChange={() => {}} expanded={true} />);
    expect(screen.getByTestId('filter-benchmark').className).not.toMatch(/bg-orange-500/);
    expect(screen.getByTestId('filter-benchmark')).toHaveAttribute('aria-pressed', 'false');
  });

  it('clicking the toggle emits benchmark: true', () => {
    const onChange = jest.fn();
    render(<FilterPanel value={DEFAULT} onChange={onChange} expanded={true} />);
    fireEvent.click(screen.getByTestId('filter-benchmark'));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ benchmark: true }));
  });

  it('clicking the toggle when active emits benchmark: false', () => {
    const onChange = jest.fn();
    render(
      <FilterPanel
        value={{ ...DEFAULT, benchmark: true }}
        onChange={onChange}
        expanded={true}
      />,
    );
    fireEvent.click(screen.getByTestId('filter-benchmark'));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ benchmark: false }));
  });

  it('highlights the toggle when benchmark is active', () => {
    render(
      <FilterPanel
        value={{ ...DEFAULT, benchmark: true }}
        onChange={() => {}}
        expanded={true}
      />,
    );
    const btn = screen.getByTestId('filter-benchmark');
    expect(btn.className).toMatch(/bg-orange-500/);
    expect(btn).toHaveAttribute('aria-pressed', 'true');
  });

  // ── A029: "no matching" toggle ────────────────────────────────────────────

  it('renders the No matching toggle', () => {
    render(<FilterPanel value={DEFAULT} onChange={() => {}} expanded={true} />);
    expect(screen.getByTestId('filter-nomatch')).toHaveTextContent('No matching only');
  });

  it('nomatch toggle is inactive by default (no nomatch on the value object)', () => {
    render(<FilterPanel value={DEFAULT} onChange={() => {}} expanded={true} />);
    expect(screen.getByTestId('filter-nomatch').className).not.toMatch(/bg-orange-500/);
    expect(screen.getByTestId('filter-nomatch')).toHaveAttribute('aria-pressed', 'false');
  });

  it('clicking the nomatch toggle emits nomatch: true', () => {
    const onChange = jest.fn();
    render(<FilterPanel value={DEFAULT} onChange={onChange} expanded={true} />);
    fireEvent.click(screen.getByTestId('filter-nomatch'));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ nomatch: true }));
  });

  it('clicking the nomatch toggle when active emits nomatch: false', () => {
    const onChange = jest.fn();
    render(
      <FilterPanel
        value={{ ...DEFAULT, nomatch: true }}
        onChange={onChange}
        expanded={true}
      />,
    );
    fireEvent.click(screen.getByTestId('filter-nomatch'));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ nomatch: false }));
  });

  it('highlights the nomatch toggle when active', () => {
    render(
      <FilterPanel
        value={{ ...DEFAULT, nomatch: true }}
        onChange={() => {}}
        expanded={true}
      />,
    );
    const btn = screen.getByTestId('filter-nomatch');
    expect(btn.className).toMatch(/bg-orange-500/);
    expect(btn).toHaveAttribute('aria-pressed', 'true');
  });

  // ── A030: My Problems toggle ──────────────────────────────────────────────

  it('renders the My Problems toggle, off by default', () => {
    render(<FilterPanel value={DEFAULT} onChange={() => {}} expanded={true} />);
    const btn = screen.getByTestId('filter-my-problems');
    expect(btn).toHaveTextContent('My problems only');
    expect(btn).toHaveAttribute('aria-pressed', 'false');
  });

  it('clicking the My Problems toggle emits myProblems: true', () => {
    const onChange = jest.fn();
    render(<FilterPanel value={DEFAULT} onChange={onChange} expanded={true} />);
    fireEvent.click(screen.getByTestId('filter-my-problems'));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ myProblems: true }));
  });

  it('clicking the My Problems toggle when active emits myProblems: false', () => {
    const onChange = jest.fn();
    render(
      <FilterPanel
        value={{ ...DEFAULT, myProblems: true }}
        onChange={onChange}
        expanded={true}
      />,
    );
    fireEvent.click(screen.getByTestId('filter-my-problems'));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ myProblems: false }));
  });

  // ── A019: moves filter ──────────────────────────────────────────────────

  it('renders 5 Moves chips with the documented labels', () => {
    render(<FilterPanel value={DEFAULT} onChange={() => {}} expanded={true} />);
    expect(screen.getByTestId('filter-moves-any')).toHaveTextContent('Any');
    expect(screen.getByTestId('filter-moves-le5')).toHaveTextContent('≤5');
    expect(screen.getByTestId('filter-moves-6-7')).toHaveTextContent('6–7');
    expect(screen.getByTestId('filter-moves-8-10')).toHaveTextContent('8–10');
    expect(screen.getByTestId('filter-moves-gt10')).toHaveTextContent('>10');
  });

  it('Any is selected by default (no moves on the value object)', () => {
    render(<FilterPanel value={DEFAULT} onChange={() => {}} expanded={true} />);
    expect(screen.getByTestId('filter-moves-any').className).toMatch(/bg-orange-500/);
    expect(screen.getByTestId('filter-moves-le5').className).not.toMatch(/bg-orange-500/);
  });

  it('clicking a moves chip emits the bucket on onChange', () => {
    const onChange = jest.fn();
    render(<FilterPanel value={DEFAULT} onChange={onChange} expanded={true} />);
    fireEvent.click(screen.getByTestId('filter-moves-6-7'));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ moves: '6-7' }));
  });

  it('clicking Any emits "any" so the search omits the param', () => {
    const onChange = jest.fn();
    render(
      <FilterPanel
        value={{ ...DEFAULT, moves: 'gt10' }}
        onChange={onChange}
        expanded={true}
      />,
    );
    fireEvent.click(screen.getByTestId('filter-moves-any'));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ moves: 'any' }));
  });

  it('highlights only the active moves chip', () => {
    render(
      <FilterPanel
        value={{ ...DEFAULT, moves: '8-10' }}
        onChange={() => {}}
        expanded={true}
      />,
    );
    expect(screen.getByTestId('filter-moves-8-10').className).toMatch(/bg-orange-500/);
    expect(screen.getByTestId('filter-moves-any').className).not.toMatch(/bg-orange-500/);
    expect(screen.getByTestId('filter-moves-le5').className).not.toMatch(/bg-orange-500/);
  });
});

describe('countActiveFilters', () => {
  it('returns 0 for default filters', () => {
    expect(countActiveFilters({ sort: 'popularity' })).toBe(0);
  });

  it('returns 0 when moves is explicitly "any"', () => {
    expect(countActiveFilters({ sort: 'popularity', moves: 'any' })).toBe(0);
  });

  it('counts each non-default field, a grade range as one', () => {
    expect(
      countActiveFilters({
        sort: 'popularity',
        gradeMin: 18,
        gradeMax: 24,
        minAscents: 50,
        minQuality: 3,
      }),
    ).toBe(3);
  });

  it('counts an open-ended grade bound as one filter', () => {
    expect(countActiveFilters({ sort: 'popularity', gradeMax: 20 })).toBe(1);
  });

  it('counts a non-default sort', () => {
    expect(countActiveFilters({ sort: 'quality' })).toBe(1);
  });

  it('counts non-default sort alongside other active filters', () => {
    expect(
      countActiveFilters({ sort: 'grade_asc', gradeMin: 18, minAscents: 50 }),
    ).toBe(3);
  });

  it('counts a non-Any moves bucket as one active filter', () => {
    expect(countActiveFilters({ sort: 'popularity', moves: '6-7' })).toBe(1);
  });

  it('counts moves alongside other filters', () => {
    expect(
      countActiveFilters({
        sort: 'quality',
        gradeMin: 18,
        moves: 'gt10',
      }),
    ).toBe(3);
  });

  it('counts an active benchmark toggle as one active filter', () => {
    expect(countActiveFilters({ sort: 'popularity', benchmark: true })).toBe(1);
  });

  it('does not count benchmark when false or absent', () => {
    expect(countActiveFilters({ sort: 'popularity', benchmark: false })).toBe(0);
    expect(countActiveFilters({ sort: 'popularity' })).toBe(0);
  });

  it('counts benchmark alongside other filters', () => {
    expect(
      countActiveFilters({ sort: 'quality', gradeMin: 18, benchmark: true }),
    ).toBe(3);
  });

  it('counts an active nomatch toggle as one active filter (A029)', () => {
    expect(countActiveFilters({ sort: 'popularity', nomatch: true })).toBe(1);
  });

  it('does not count nomatch when false or absent', () => {
    expect(countActiveFilters({ sort: 'popularity', nomatch: false })).toBe(0);
    expect(countActiveFilters({ sort: 'popularity' })).toBe(0);
  });

  it('counts nomatch alongside benchmark', () => {
    expect(
      countActiveFilters({ sort: 'popularity', benchmark: true, nomatch: true }),
    ).toBe(2);
  });

  it('counts an active My Problems toggle as one active filter (A030)', () => {
    expect(countActiveFilters({ sort: 'popularity', myProblems: true })).toBe(1);
    expect(countActiveFilters({ sort: 'popularity', myProblems: false })).toBe(0);
  });
});
