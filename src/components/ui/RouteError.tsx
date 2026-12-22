"use client";

import { useTransition } from "react";
import { ErrorState } from "./ErrorState";

export interface RouteErrorProps {
  error: unknown;
  retry: () => void;
}

export function RouteFailure({ error, retry, publicPage = false, fullPage = false }: RouteErrorProps & { publicPage?: boolean; fullPage?: boolean }) {
  const [retrying, startTransition] = useTransition();
  const digest = error && typeof error === "object" && "digest" in error ? error.digest : undefined;
  const reference = typeof digest === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(digest) ? digest : undefined;
  return <ErrorState heading="h1" title="Something went wrong" message={publicPage ? "We couldn't load this page. Try again or return to the website." : "We couldn't load this section. Try again to recover. Unsaved changes may be lost."} reference={reference} fullPage={fullPage} onRetry={() => startTransition(() => retry())} retrying={retrying} backHref={publicPage ? "/" : "/dashboard"} backLabel={publicPage ? "Back to website" : "Dashboard"} />;
}

export default function RouteError(props: RouteErrorProps) {
  return <RouteFailure {...props} />;
}
