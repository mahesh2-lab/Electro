"use client";

import React, { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { authClient } from "../lib/auth-client";
import { BRAND_NAME } from "../lib/brand";
import { LEGAL_VERSION } from "../lib/legal";
import { LoadingButton } from "./ui/CircuitLoader";
import { clearCirkitBrowserData, notifyCirkitSignOut } from "../utils/browserPrivacy";

type AuthStep = "email" | "password" | "signup";

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export const LoginPage: React.FC<{ initialStep?: AuthStep }> = ({
  initialStep = "email",
}) => {
  const router = useRouter();
  const { data: sessionData, refetch: refetchSession } =
    authClient.useSession();

  const [step, setStep] = useState<AuthStep>(initialStep);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [ageBand, setAgeBand] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const passwordInputRef = useRef<HTMLInputElement>(null);

  const handleEmailContinue = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setErrorMsg("Enter your email address to continue.");
      return;
    }
    if (!isValidEmail(trimmed)) {
      setErrorMsg("Enter a valid email address (e.g. alex@cirkit.io).");
      return;
    }
    setErrorMsg(null);
    setPassword("");
    setStep("password");
    window.setTimeout(() => {
      passwordInputRef.current?.focus();
    }, 30);
  };

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const signup = step === "signup";
    if (!signup && !password) {
      setErrorMsg("Enter your password to sign in.");
      return;
    }
    if (signup && !trimmedName) {
      setErrorMsg("Enter your name so we can label your bench workspace.");
      return;
    }
    if (signup && !isValidEmail(trimmedEmail)) {
      setErrorMsg("Enter a valid email address (e.g. alex@cirkit.io).");
      return;
    }
    if (signup && password.length < 8) {
      setErrorMsg("Choose a password with at least 8 characters.");
      return;
    }
    if (signup && ageBand !== "adult") {
      setErrorMsg("Registration is currently available to users aged 18 or older. Under-18 registration is not yet available.");
      return;
    }
    if (signup && !acceptedTerms) {
      setErrorMsg("Please accept the Terms of Service before creating your account.");
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const credentials = { email: trimmedEmail, password };
      const signupData = { ...credentials, name: trimmedName, acceptedTermsVersion: LEGAL_VERSION, ageBand };
      const { error } = signup
        ? await authClient.signUp.email(signupData)
        : await authClient.signIn.email(credentials);
      if (error) {
        setErrorMsg(error.message || (signup ? "Could not create account." : "Invalid email or password."));
        setSubmitting(false);
        return;
      }
      clearCirkitBrowserData();
      await refetchSession();
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Unable to reach authentication server."
      );
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setErrorMsg(null);
    setSigningOut(true);
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error(result.error.message || "Could not sign out.");
      clearCirkitBrowserData();
      notifyCirkitSignOut();
      await refetchSession();
      setEmail("");
      setPassword("");
      setFullName("");
      setStep("email");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to sign out."
      );
    } finally {
      setSigningOut(false);
    }
  };

  const heroHeading =
    step === "signup"
      ? "Join the bench!"
      : step === "password"
        ? "Verify your pass"
        : "Welcome back!";

  const activeUser = sessionData?.user;

  return (
    <div className="cb-login-page">
      <div className="cb-login-grid-backdrop" aria-hidden="true" />

      <div className="cb-login-art-layer" aria-hidden="true">
        <Image
          src="/art/login-circuit-raccoon.png"
          alt=""
          width={1024}
          height={576}
          preload
          unoptimized
          className="cb-login-art-img"
        />
      </div>

      <header className="cb-login-header">
        <Link href="/" className="cb-login-brand">
          <span className="cb-login-brand-badge" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
              <circle
                cx="7"
                cy="12"
                r="2.6"
                stroke="#ffffff"
                strokeWidth="2.1"
              />
              <circle
                cx="17"
                cy="7"
                r="2.6"
                stroke="#ffffff"
                strokeWidth="2.1"
              />
              <circle
                cx="17"
                cy="17"
                r="2.6"
                stroke="#ffffff"
                strokeWidth="2.1"
              />
              <path
                d="M9.6 12H12.5L15 8.6M12.5 12L15 15.4"
                stroke="#ffffff"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="cb-login-brand-name">{BRAND_NAME}</span>
        </Link>
      </header>

      <main className="cb-login-main">
        <div className="cb-login-column">
          <h1 className="cb-login-hero-title">{heroHeading}</h1>

          {activeUser && step === "email" && (
            <div className="cb-login-session-banner">
              <div className="cb-login-session-copy">
                <span className="cb-login-session-dot" aria-hidden="true" />
                <span>
                  Signed in as <strong>{activeUser.email}</strong>
                </span>
              </div>
              <div className="cb-login-session-actions">
                <Link href="/dashboard" className="cb-login-session-open">
                  Open dashboard
                </Link>
                <LoadingButton
                  className="cb-login-session-clear"
                  loading={signingOut}
                  loadingLabel="Signing out…"
                  loaderVariant="ink"
                  onClick={() => void handleSignOut()}
                >
                  Sign out
                </LoadingButton>
              </div>
            </div>
          )}

          <section
            className="cb-login-card"
            aria-labelledby="cb-login-card-title"
          >
            {step === "email" && (
              <form onSubmit={handleEmailContinue} noValidate>
                <h2 id="cb-login-card-title" className="cb-login-card-title">
                  Sign into {BRAND_NAME}
                </h2>

                <div className="cb-login-field">
                  <label htmlFor="cb-login-email" className="cb-login-label">
                    Enter your email address
                  </label>
                  <input
                    id="cb-login-email"
                    type="email"
                    autoComplete="email"
                    autoFocus
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="alex@cirkit.io"
                    className={`cb-login-input ${errorMsg ? "has-error" : ""}`}
                    aria-invalid={Boolean(errorMsg)}
                    aria-describedby={
                      errorMsg ? "cb-login-error-text" : undefined
                    }
                  />
                </div>

                {errorMsg && (
                  <p
                    id="cb-login-error-text"
                    className="cb-login-error"
                    role="alert"
                  >
                    {errorMsg}
                  </p>
                )}

                <button type="submit" className="cb-login-primary-btn">
                  Continue with email
                </button>

                <div className="cb-login-card-footer">
                  <p className="cb-login-footer-copy">
                    Don&apos;t have an account?{" "}
                    <Link href="/signup" className="cb-login-inline-link">
                      Create one.
                    </Link>
                  </p>
                </div>
              </form>
            )}

            {step === "password" && (
              <form onSubmit={(e) => void handleCredentialsSubmit(e)} noValidate>
                <button
                  type="button"
                  className="cb-login-back-btn"
                  onClick={() => {
                    setErrorMsg(null);
                    setPassword("");
                    setStep("email");
                  }}
                >
                  <ArrowLeft size={14} strokeWidth={2} />
                  <span>Change email</span>
                </button>

                <h2 id="cb-login-card-title" className="cb-login-card-title">
                  Enter your password
                </h2>
                <p className="cb-login-verify-sub">
                  Signing into {BRAND_NAME} as <strong>{email.trim()}</strong>.
                </p>

                <div className="cb-login-field">
                  <label
                    htmlFor="cb-login-password"
                    className="cb-login-label"
                  >
                    Password
                  </label>
                  <input
                    ref={passwordInputRef}
                    id="cb-login-password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Enter your password"
                    className={`cb-login-input ${errorMsg ? "has-error" : ""}`}
                    aria-invalid={Boolean(errorMsg)}
                    aria-describedby={
                      errorMsg ? "cb-login-error-text" : undefined
                    }
                  />
                </div>

                {errorMsg && (
                  <p
                    id="cb-login-error-text"
                    className="cb-login-error"
                    role="alert"
                  >
                    {errorMsg}
                  </p>
                )}

                <LoadingButton
                  type="submit"
                  className="cb-login-primary-btn"
                  loading={submitting}
                  loadingLabel="Signing in…"
                  loaderVariant="inverse"
                >
                  Sign into {BRAND_NAME}
                </LoadingButton>

                <div className="cb-login-card-footer">
                  <p className="cb-login-footer-copy">
                    Need an account?{" "}
                    <Link href="/signup" className="cb-login-inline-link">
                      Create one.
                    </Link>
                  </p>
                </div>
              </form>
            )}

            {step === "signup" && (
              <form onSubmit={(e) => void handleCredentialsSubmit(e)} noValidate>
                <h2 id="cb-login-card-title" className="cb-login-card-title">
                  Create your bench account
                </h2>

                <div className="cb-login-field">
                  <label htmlFor="cb-signup-age" className="cb-login-label">Age eligibility</label>
                  <select
                    id="cb-signup-age"
                    className="cb-login-input"
                    value={ageBand}
                    onChange={(event) => {
                      setAgeBand(event.target.value);
                      setFullName("");
                      setEmail("");
                      setPassword("");
                      setAcceptedTerms(false);
                      setErrorMsg(null);
                    }}
                    required
                    disabled={submitting}
                  >
                    <option value="">Select age group</option>
                    <option value="adult">18 or older</option>
                    <option value="teen">13–17</option>
                    <option value="child">Under 13</option>
                  </select>
                  {ageBand === "teen" && <p className="cb-login-error" role="status">Registration for ages 13–17 will open after verified parental consent is available. Please do not submit personal information or identity documents.</p>}
                  {ageBand === "child" && <p className="cb-login-error" role="status">Cirkit is not available to users under 13.</p>}
                </div>

                {ageBand === "adult" && <>
                <div className="cb-login-field">
                  <label htmlFor="cb-login-name" className="cb-login-label">
                    Full name
                  </label>
                  <input
                    id="cb-login-name"
                    type="text"
                    autoComplete="name"
                    autoFocus
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Alex Rivera"
                    className="cb-login-input"
                  />
                </div>

                <div className="cb-login-field">
                  <label
                    htmlFor="cb-signup-email"
                    className="cb-login-label"
                  >
                    Work or lab email
                  </label>
                  <input
                    id="cb-signup-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="alex@cirkit.io"
                    className="cb-login-input"
                  />
                </div>

                <div className="cb-login-field">
                  <label
                    htmlFor="cb-signup-password"
                    className="cb-login-label"
                  >
                    Password
                  </label>
                  <input
                    id="cb-signup-password"
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Minimum 8 characters"
                    className={`cb-login-input ${errorMsg ? "has-error" : ""}`}
                    aria-invalid={Boolean(errorMsg)}
                    aria-describedby={
                      errorMsg ? "cb-login-error-text" : undefined
                    }
                  />
                </div>

                <div className="cb-login-legal">
                  <label className="cb-login-terms">
                    <input type="checkbox" checked={acceptedTerms} onChange={(event) => { setAcceptedTerms(event.target.checked); setErrorMsg(null); }} required />
                    <span>I agree to the <Link href="/terms" target="_blank" rel="noopener noreferrer">Terms of Service</Link> and acknowledge the <Link href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</Link>.</span>
                  </label>
                </div>

                {errorMsg && (
                  <p
                    id="cb-login-error-text"
                    className="cb-login-error"
                    role="alert"
                  >
                    {errorMsg}
                  </p>
                )}

                <LoadingButton
                  type="submit"
                  className="cb-login-primary-btn"
                  loading={submitting}
                  loadingLabel="Creating account…"
                  loaderVariant="inverse"
                >
                  Create bench account
                </LoadingButton>
                </>}

                <div className="cb-login-card-footer">
                  <p className="cb-login-footer-copy">
                    Already have an account?{" "}
                    <Link href="/login" className="cb-login-inline-link">
                      Sign in.
                    </Link>
                  </p>
                </div>
              </form>
            )}
          </section>
          <nav className="cb-login-legal-links" aria-label="Legal and support">
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/cookies">Cookies</Link>
            <Link href="/contact">Support</Link>
          </nav>
        </div>

        <div className="cb-login-mobile-art" aria-hidden="true">
          <Image
            src="/art/login-circuit-raccoon.png"
            alt=""
            width={1024}
            height={576}
            unoptimized
            className="cb-login-mobile-art-img"
          />
        </div>
      </main>
    </div>
  );
};
