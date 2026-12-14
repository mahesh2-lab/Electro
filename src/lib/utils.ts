import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function getInitials(name?: string | null, email?: string | null): string {
  const cleaned = (name ?? "").trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  if (words.length === 1 && words[0].length >= 2) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return ((email ?? "").trim()[0] || "E").toUpperCase();
}

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
