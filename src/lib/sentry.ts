import * as Sentry from "@sentry/nextjs";

export function getSentryRelease(): string {
  return (
    process.env.SENTRY_RELEASE ||
    process.env.NEXT_PUBLIC_SENTRY_RELEASE ||
    "cirkit@0.1.0"
  );
}

export function getSentryEnvironment(): string {
  return (
    process.env.SENTRY_ENVIRONMENT ||
    process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ||
    process.env.NODE_ENV ||
    "development"
  );
}

export interface SentryErrorContext {
  area?: string;
  route?: string;
  extra?: Record<string, string | number | boolean | undefined>;
}

/**
 * Report an unexpected exception to Sentry without attaching PII (emails, tokens, or request bodies).
 */
export function captureSentryException(
  error: unknown,
  context?: SentryErrorContext,
): void {
  const err = error instanceof Error ? error : new Error(String(error));
  Sentry.withScope((scope) => {
    if (context?.area) scope.setTag("area", context.area);
    if (context?.route) scope.setTag("route", context.route);
    if (context?.extra) {
      for (const [key, value] of Object.entries(context.extra)) {
        if (value !== undefined) scope.setExtra(key, value);
      }
    }
    Sentry.captureException(err);
  });
}

/**
 * Associate an opaque user ID for "users affected" and "crash-free users" metrics without PII.
 */
export function setSentryUser(userId: string | null): void {
  Sentry.setUser(userId ? { id: userId } : null);
}
