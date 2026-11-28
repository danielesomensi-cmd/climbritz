'use client';

import { useEffect, useRef, useState } from 'react';
import {
  sendGenerationFeedback,
  type FeedbackRating,
  type GenerationFeedback,
  type PerceivedDifficulty,
} from '@/app/lib/api';
import Chip from '@/components/ui/Chip';
import { haptic } from '@/lib/feedback/haptics';

// Feedback on a generated problem: 👍 / 👎 plus how the grade felt. This is the
// signal the generator is tuned on, so it is deliberately cheap to give — one
// tap, optimistic, no account needed (guests rate too). Tapping the active
// option again clears it. The line under the chips says what happened —
// "Saved" once the server confirms (a chip changing colour alone left testers
// unsure it had been stored), or that it could not be saved, in which case the
// tap is reverted. Never a toast, never a redirect.

const RATINGS: Array<{ value: FeedbackRating; icon: string; label: string }> = [
  { value: 'up', icon: '👍', label: 'Good problem' },
  { value: 'down', icon: '👎', label: 'Bad problem' },
];

const DIFFICULTIES: Array<{ value: PerceivedDifficulty; label: string }> = [
  { value: 'too_easy', label: 'Too easy' },
  { value: 'right', label: 'About right' },
  { value: 'too_hard', label: 'Too hard' },
];

interface ProblemFeedbackProps {
  /** The generator roll being rated. */
  generationId: string;
  initialRating?: FeedbackRating | null;
  initialPerceivedDifficulty?: PerceivedDifficulty | null;
  question?: string;
  className?: string;
}

export default function ProblemFeedback({
  generationId,
  initialRating = null,
  initialPerceivedDifficulty = null,
  question = 'How is this problem?',
  className = '',
}: ProblemFeedbackProps) {
  const [value, setValue] = useState<GenerationFeedback>({
    rating: initialRating,
    perceived_difficulty: initialPerceivedDifficulty,
  });
  const [status, setStatus] = useState<'idle' | 'saved' | 'failed'>('idle');

  // What the server last confirmed (what a failed write reverts to), and a
  // per-field counter so a slow response never overwrites a newer tap.
  const confirmed = useRef<GenerationFeedback>(value);
  const seq = useRef({ rating: 0, perceived_difficulty: 0 });
  const currentGeneration = useRef(generationId);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // A new roll (or a freshly loaded problem) starts from its own answers.
  useEffect(() => {
    const next = { rating: initialRating, perceived_difficulty: initialPerceivedDifficulty };
    currentGeneration.current = generationId;
    confirmed.current = next;
    seq.current = { rating: 0, perceived_difficulty: 0 };
    setValue(next);
    setStatus('idle');
  }, [generationId, initialRating, initialPerceivedDifficulty]);

  const update = <K extends keyof GenerationFeedback>(field: K, tapped: GenerationFeedback[K]) => {
    const next = value[field] === tapped ? null : tapped;
    const ticket = ++seq.current[field];
    const forGeneration = generationId;
    setValue((v) => ({ ...v, [field]: next }));
    setStatus('idle');
    void haptic('light');
    sendGenerationFeedback(generationId, { [field]: next } as Partial<GenerationFeedback>)
      .then(() => {
        if (currentGeneration.current !== forGeneration) return;
        confirmed.current = { ...confirmed.current, [field]: next };
        if (mounted.current && seq.current[field] === ticket) setStatus('saved');
      })
      .catch(() => {
        if (!mounted.current || currentGeneration.current !== forGeneration) return;
        if (seq.current[field] !== ticket) return;
        setValue((v) => ({ ...v, [field]: confirmed.current[field] }));
        setStatus('failed');
      });
  };

  return (
    <section
      data-testid="problem-feedback"
      aria-label={question}
      className={`space-y-2 ${className}`}
    >
      <div className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
        {question}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {RATINGS.map((r) => (
          <Chip
            key={r.value}
            data-testid={`feedback-${r.value}`}
            aria-label={r.label}
            selected={value.rating === r.value}
            onClick={() => update('rating', r.value)}
            className="min-w-[48px] text-lg"
          >
            <span aria-hidden="true">{r.icon}</span>
          </Chip>
        ))}
        <span className="mx-1 h-6 w-px bg-zinc-700" aria-hidden="true" />
        {DIFFICULTIES.map((d) => (
          <Chip
            key={d.value}
            data-testid={`feedback-${d.value}`}
            selected={value.perceived_difficulty === d.value}
            onClick={() => update('perceived_difficulty', d.value)}
          >
            {d.label}
          </Chip>
        ))}
      </div>
      <p
        data-testid="feedback-error"
        data-status={status}
        role="status"
        aria-live="polite"
        className={`min-h-[1rem] text-xs ${status === 'saved' ? 'text-emerald-400' : 'text-zinc-500'}`}
      >
        {status === 'failed' && 'Couldn’t save feedback'}
        {status === 'saved' && '✓ Saved — thanks, this helps improve the generator'}
      </p>
    </section>
  );
}
