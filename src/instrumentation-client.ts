import * as Sentry from "@sentry/nextjs";
import { getSentryEnvironment, getSentryRelease } from "./lib/sentry";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

Sentry.init({
  dsn,
  enabled: Boolean(dsn),
  release: getSentryRelease(),
  environment: getSentryEnvironment(),

  // Performance monitoring: powers Slow pages, API route traces, and Web Vitals (LCP, INP, CLS, FCP, TTFB).
  tracesSampleRate: process.env.NODE_ENV === "production" ? 0.2 : 1.0,
  replaysSessionSampleRate: process.env.NODE_ENV === "production" ? 0.05 : 0.1,
  replaysOnErrorSampleRate: 1.0,
  integrations: [
    Sentry.replayIntegration({ maskAllText: true, blockAllMedia: true }),
    Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] }),
  ],
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
