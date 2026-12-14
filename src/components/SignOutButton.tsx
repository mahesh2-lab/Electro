"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { authClient } from "../lib/auth-client";

export const SignOutButton: React.FC = () => {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const signOut = async () => {
    setError(null);
    setPending(true);
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setError(result.error.message || "Could not sign out.");
        setPending(false);
        return;
      }
      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign out.");
      setPending(false);
    }
  };

  return (
    <div className="cb-signout-wrap">
      <button
        type="button"
        className="cb-signout-button"
        aria-label={pending ? "Signing out" : "Sign out"}
        onClick={() => void signOut()}
        disabled={pending}
      >
        <LogOut size={15} />
        {pending ? "Signing out…" : "Sign out"}
      </button>
      {error && (
        <span className="cb-signout-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
};
