"use client";

import { RouteFailure, type RouteErrorProps } from "../components/ui/RouteError";

export default function GlobalError(props: RouteErrorProps) {
  return (
    <html lang="en">
      <body style={{ margin: 0 }}>
        <RouteFailure {...props} publicPage fullPage />
      </body>
    </html>
  );
}
