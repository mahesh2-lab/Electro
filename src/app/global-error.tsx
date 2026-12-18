"use client";

import type { RouteErrorProps } from "../components/ui/RouteError";

export default function GlobalError({ retry }: RouteErrorProps) {
  return (
    <html lang="en">
      <body>
        <main role="alert">
          <h1>Cirkit could not load</h1>
          <button type="button" onClick={() => retry()}>Try again</button>
        </main>
      </body>
    </html>
  );
}
