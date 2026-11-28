'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import { currentAppPath, saveReturnTo } from '@/lib/auth/return-to';

/** Navigate to /sign-in, remembering the current screen (or `returnTo`) so the
 *  user lands back on it afterwards. SPA navigation only (Capacitor rule 5). */
export function useGoToSignIn(): (returnTo?: string) => void {
  const router = useRouter();
  return useCallback(
    (returnTo?: string) => {
      saveReturnTo(returnTo ?? currentAppPath());
      router.push('/sign-in');
    },
    [router],
  );
}

interface SignInPromptProps {
  /** One line saying what the account is for, e.g. "Sign in to save your logs." */
  message?: string;
  /** Override the return target (defaults to the current screen). */
  returnTo?: string;
  /** Optional "Not now" handler — shown as a ghost button when provided. */
  onDismiss?: () => void;
  testid?: string;
  className?: string;
}

// Guest mode — the inline prompt shown when a signed-out user taps a save
// action. Never a silent failure and never a redirect mid-use: the user
// decides whether to leave the screen.
export default function SignInPrompt({
  message = 'A free account keeps what you save.',
  returnTo,
  onDismiss,
  testid = 'sign-in-prompt',
  className = '',
}: SignInPromptProps) {
  const goToSignIn = useGoToSignIn();
  return (
    <div
      data-testid={testid}
      role="status"
      className={`rounded-lg border border-orange-500/30 bg-orange-500/[0.06] p-3 ${className}`}
    >
      <p className="text-sm text-zinc-200">{message}</p>
      <div className="mt-2 flex gap-2">
        <Button
          className="flex-1"
          data-testid={`${testid}-action`}
          onClick={() => goToSignIn(returnTo)}
        >
          Sign in to save
        </Button>
        {onDismiss && (
          <Button variant="ghost" data-testid={`${testid}-dismiss`} onClick={onDismiss}>
            Not now
          </Button>
        )}
      </div>
    </div>
  );
}
