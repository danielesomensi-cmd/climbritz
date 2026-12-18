'use client';

import { useEffect, useState } from "react";
import Link from "next/link";
import { SignUp } from "@clerk/clerk-react";
import AuthShell, { nativeClerkAppearance, webClerkAppearance } from "@/components/AuthShell";
import SocialSignIn from "@/components/SocialSignIn";
import { getNativePlatform, type NativePlatform } from "@/lib/auth/native-auth";

// See app/sign-in/page.tsx for why @clerk/clerk-react and routing="hash".
// B033 Phase 2.6: branded shell + shared Clerk appearance.
//
// The hint under the widget states the two password rules up front: Clerk
// rejects short passwords and (HIBP check) ones found in a data breach, and a
// new user otherwise only learns that after submitting.
export default function SignUpPage() {
  // Known only after mount (static export), and the widget depends on it.
  const [platform, setPlatform] = useState<NativePlatform | null>(null);
  useEffect(() => {
    setPlatform(getNativePlatform());
  }, []);

  return (
    <AuthShell>
      {platform === "ios" && <SocialSignIn />}
      {platform && (
        <SignUp
          routing="hash"
          appearance={platform === "web" ? webClerkAppearance : nativeClerkAppearance}
        />
      )}
      <p className="mt-4 max-w-sm text-xs text-zinc-400 text-center">
        Password: at least 8 characters. Very common passwords (like
        &quot;password123&quot;) are rejected — pick one you don&apos;t use elsewhere.
        We&apos;ll email you a 6-digit code to confirm.
      </p>
      <p className="mt-4 text-sm text-center">
        <Link
          href="/"
          data-testid="continue-as-guest"
          className="inline-block py-2 text-zinc-400 underline underline-offset-4 hover:text-zinc-200"
        >
          Continue without an account
        </Link>
      </p>
    </AuthShell>
  );
}
