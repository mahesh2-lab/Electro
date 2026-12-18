"use client";

import { useEffect } from "react";
import Link from "next/link";

export interface RouteErrorProps {
  error: unknown;
  retry: () => void;
}

export default function RouteError({ error, retry }: RouteErrorProps) {
  useEffect(() => {
    console.error("Cirkit could not render this page", error);
  }, [error]);

  return (
    <section role="alert" className="cb-app-state">
      <h1>This page could not be displayed</h1>
      <p>Try again to reload this section. Unsaved changes may be lost.</p>
      <button type="button" className="cb-dash-button primary" onClick={() => retry()}>
        Try again
      </button>
      <Link href="/dashboard">Go to dashboard</Link>
    </section>
  );
}
