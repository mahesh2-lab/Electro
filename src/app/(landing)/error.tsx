"use client";

import { RouteFailure, type RouteErrorProps } from "../../components/ui/RouteError";

export default function LandingError(props: RouteErrorProps) {
  return <RouteFailure {...props} publicPage fullPage />;
}
