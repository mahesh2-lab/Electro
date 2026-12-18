"use client";

import { useSyncExternalStore } from "react";

function formatSavedTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time unavailable";
  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatRelativeEditedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";

  const elapsedHours = Math.floor((Date.now() - date.getTime()) / 3_600_000);
  if (elapsedHours < 1) return "Just now";
  if (elapsedHours < 24) return `${elapsedHours}h ago`;
  const elapsedDays = Math.floor(elapsedHours / 24);
  if (elapsedDays === 1) return "Yesterday";
  if (elapsedDays < 7) return `${elapsedDays}d ago`;

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
  }).format(date);
}

// Use the same timestamp on the server and on the first hydration render.
const subscribe = () => () => {};

export function ProjectTime({ value, format }: { value: string; format: "time" | "relative" }) {
  const local = useSyncExternalStore(subscribe, () => true, () => false);
  const fallback = format === "time" ? value.slice(11, 16) + " UTC" : value.slice(0, 10);
  const label = local
    ? format === "time" ? formatSavedTime(value) : formatRelativeEditedAt(value)
    : fallback;
  return <time dateTime={value}>{label}</time>;
}
