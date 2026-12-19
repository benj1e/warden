"use client";

import { useUser } from "@clerk/nextjs";

export function CurrentUserSummary() {
  const { isLoaded, isSignedIn, user } = useUser();

  if (!isLoaded) {
    return (
      <div className="hidden min-w-0 text-right sm:block" aria-live="polite">
        <p className="text-xs font-medium text-muted-foreground">Checking session…</p>
      </div>
    );
  }

  if (!isSignedIn || !user) {
    return (
      <div className="hidden min-w-0 text-right sm:block" aria-live="polite">
        <p className="text-xs font-medium text-muted-foreground">No active session</p>
      </div>
    );
  }

  const displayName =
    user.fullName || user.username || user.primaryEmailAddress?.emailAddress || "Signed-in user";
  const email = user.primaryEmailAddress?.emailAddress;

  return (
    <div className="hidden min-w-0 text-right sm:block" aria-label="Current signed-in user">
      <p className="max-w-48 truncate text-xs font-medium text-foreground">{displayName}</p>
      {email && <p className="max-w-48 truncate text-[11px] text-muted-foreground">{email}</p>}
    </div>
  );
}
