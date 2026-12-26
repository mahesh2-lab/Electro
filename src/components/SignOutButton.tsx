"use client";

import { friendlyError } from "../lib/requestError";

import { ErrorNotice } from "./ui/ErrorState";

import React, { useState } from "react";
import { LogOut } from "lucide-react";
import { authClient } from "../lib/auth-client";
import { setSentryUser } from "../lib/sentry";
import { LoadingButton } from "./ui/CircuitLoader";
import { clearCirkitBrowserData, notifyCirkitSignOut } from "../utils/browserPrivacy";

export const SignOutButton: React.FC = () => {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const signOut = async () => {
    setError(null);
    setPending(true);
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setError("Could not sign out. Try again.");
        setPending(false);
        return;
      }
      setSentryUser(null);
      clearCirkitBrowserData();
      notifyCirkitSignOut();
      window.location.replace("/");
    } catch (err) {
      setError(friendlyError(err, "Could not sign out. Try again."));
      setPending(false);
    }
  };

  return (
    <div className="cb-signout-wrap">
      <LoadingButton
        className="cb-signout-button"
        aria-label={pending ? "Signing out" : "Sign out"}
        loading={pending}
        loadingLabel="Signing out…"
        loaderVariant="ink"
        onClick={() => void signOut()}
      >
        <LogOut size={15} aria-hidden="true" />
        <span>Sign out</span>
      </LoadingButton>
      {error && (
        <ErrorNotice message={error} compact />
      )}
    </div>
  );
};
