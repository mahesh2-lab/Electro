"use client";

import { RouteFailure, type RouteErrorProps } from "../../components/ui/RouteError";

export default function AppError(props: RouteErrorProps) {
  return <RouteFailure {...props} fullPage />;
}
