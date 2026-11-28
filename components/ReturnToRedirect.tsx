'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@clerk/clerk-react';
import { consumeReturnTo, currentAppPath, isAuthPath } from '@/lib/auth/return-to';

// Guest mode — after sign-in, go back to the screen the user came from.
//
// Clerk always lands on its configured redirect ("/" unless an env override
// says otherwise). Rather than fight Clerk's redirect priority rules (and the
// iOS `capacitor:` origin handling in ClerkSpaProvider), we let it finish and
// then replace the route with the remembered target. Waiting until the route
// has left /sign-in·/sign-up is deliberate: replacing earlier would race
// Clerk's own navigation and lose. Renders nothing.
export default function ReturnToRedirect() {
  const router = useRouter();
  const pathname = usePathname();
  const { isLoaded, isSignedIn } = useAuth();

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    if (isAuthPath(pathname)) return;
    const target = consumeReturnTo();
    if (target && target !== currentAppPath()) {
      router.replace(target);
    }
  }, [isLoaded, isSignedIn, pathname, router]);

  return null;
}
