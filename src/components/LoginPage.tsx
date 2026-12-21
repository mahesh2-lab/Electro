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

type AuthStep = "email" | "password" | "signup" | "verify";
type SocialProvider = "google" | "github";

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export const LoginPage: React.FC<{ initialStep?: AuthStep; socialEnabled: Record<SocialProvider, boolean>; oauthError?: boolean }> = ({
  initialStep = "email",
  socialEnabled,
  oauthError,
}) => {
  const router = useRouter();
  const { data: sessionData, refetch: refetchSession } =
    authClient.useSession();

  const [step, setStep] = useState<AuthStep>(initialStep);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(oauthError ? "Could not sign in with that provider. Make sure your provider email is verified and try again." : null);
  const [submitting, setSubmitting] = useState(false);
  const [socialLoading, setSocialLoading] = useState<SocialProvider | null>(null);
  const [verificationCode, setVerificationCode] = useState("");
  const [verificationMessage, setVerificationMessage] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  const passwordInputRef = useRef<HTMLInputElement>(null);

  async function sendSignupCode() {
    const response = await fetch("/api/signup-verification", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim(), acceptedTermsVersion: LEGAL_VERSION }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not send verification email.");
    setVerificationCode("");
    setVerificationMessage("Verification code sent. Check your inbox and spam folder.");
    setStep("verify");
  }

  async function signInSocial(provider: SocialProvider) {
    if (step === "signup" && !acceptedTerms) {
      setErrorMsg("Accept the Terms of Service before continuing.");
      return;
    }
    setSocialLoading(provider);
    setErrorMsg(null);
    try {
      clearCirkitBrowserData();
      const { error } = await authClient.signIn.social({ provider, callbackURL: "/dashboard", errorCallbackURL: step === "signup" ? "/signup" : "/login", additionalData: { acceptedTermsVersion: LEGAL_VERSION } });
      if (error) throw new Error(error.message || "Could not connect to the provider.");
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "Could not connect to the provider.");
      setSocialLoading(null);
    }
  }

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
    const signup = step === "signup" || step === "verify";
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
    if (signup && !acceptedTerms) {
      setErrorMsg("Please accept the Terms of Service before creating your account.");
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const credentials = { email: trimmedEmail, password };
      if (step === "signup") {
        await sendSignupCode();
        return;
      }
      if (step === "verify") {
        const signupData = { ...credentials, name: trimmedName, acceptedTermsVersion: LEGAL_VERSION, verificationCode: verificationCode.trim() };
        const result = await authClient.signUp.email(signupData);
        if (result.error) throw new Error(result.error.message || "Could not verify your email.");
      }
      const { error } = await authClient.signIn.email(credentials);
      if (error) {
        setErrorMsg(error.code === "EMAIL_NOT_VERIFIED" ? "Check your email for a verification link, then sign in again." : error.message || "Invalid email or password.");
        if (step === "verify") { setStep("password"); setVerificationCode(""); }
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
    } finally {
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
    step === "verify" ? "Check your inbox!" : step === "signup"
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

                <button type="submit" className="cb-login-primary-btn" disabled={Boolean(socialLoading)}>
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
                  loadingLabel="Sending verification code…"
                  disabled={Boolean(socialLoading)}
                  loaderVariant="inverse"
                >
                  Send verification code
                </LoadingButton>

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
            {step === "verify" && (
              <form onSubmit={(e) => void handleCredentialsSubmit(e)}>
                <button type="button" className="cb-login-back-btn" disabled={submitting} onClick={() => { setStep("signup"); setVerificationCode(""); setErrorMsg(null); }}>
                  <ArrowLeft size={14} /> Change details
                </button>
                <h2 id="cb-login-card-title" className="cb-login-card-title">Verify your email</h2>
                <p className="cb-login-verify-sub">Enter the code sent to <strong>{email.trim()}</strong>. Your account will be created only after verification.</p>
                <div className="cb-login-field">
                  <label htmlFor="cb-signup-code" className="cb-login-label">Verification code</label>
                  <input id="cb-signup-code" className="cb-login-input" autoComplete="one-time-code" autoFocus autoCapitalize="characters" spellCheck={false} value={verificationCode} onChange={(e) => { setVerificationCode(e.target.value.toUpperCase()); setErrorMsg(null); }} maxLength={16} pattern="[A-Fa-f0-9]{16}" required placeholder="16-character code" />
                </div>
                {verificationMessage && <p className="cb-login-verify-sub" role="status">{verificationMessage}</p>}
                {errorMsg && <p className="cb-login-error" role="alert">{errorMsg}</p>}
                <LoadingButton type="submit" className="cb-login-primary-btn" loading={submitting} loaderVariant="inverse" loadingLabel="Verifying email.">Verify and create account</LoadingButton>
                <div className="cb-login-card-footer">
                  <button type="button" className="cb-login-inline-link" disabled={submitting} onClick={async () => { setSubmitting(true); setErrorMsg(null); setVerificationMessage(""); try { await sendSignupCode(); } catch (error) { setErrorMsg(error instanceof Error ? error.message : "Could not resend code."); } finally { setSubmitting(false); } }}>Resend code</button>
                  <span className="cb-login-footer-copy">Expires in 10 minutes</span>
                </div>
              </form>
            )}
            {(step === "email" || step === "signup") && (
              <div className="cb-login-social">
                <div className="cb-login-divider"><span>or continue with</span></div>
                {(["google", "github"] as const).map((provider) => (
                  <LoadingButton key={provider} className="cb-login-social-btn" loading={socialLoading === provider} disabled={submitting || Boolean(socialLoading) || !socialEnabled[provider]} onClick={() => void signInSocial(provider)} title={!socialEnabled[provider] ? "Not configured" : undefined}>
                    {provider === "github" ? <Image src="/assets/ui/icons/github.svg" width={18} height={18} alt="" /> : <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.9 6.1-15z"/><path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.5l-6.6-5.1c-1.8 1.2-4.1 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3A20.4 20.4 0 0 0 24 44z"/><path fill="#FBBC05" d="M12.6 27.9a12 12 0 0 1 0-7.8v-5.3H5.8a20 20 0 0 0 0 18.4z"/><path fill="#EA4335" d="M24 11.7c3 0 5.7 1 7.8 3l5.8-5.8A19.4 19.4 0 0 0 24 4 20.4 20.4 0 0 0 5.8 14.8l6.8 5.3c1.6-4.9 6.1-8.4 11.4-8.4z"/></svg>}
                    Continue with {provider === "google" ? "Google" : "GitHub"}
                  </LoadingButton>
                ))}
                {step === "email" && <p className="cb-login-footer-copy">By continuing with a provider, you agree to the <Link className="cb-login-inline-link" href="/terms">Terms</Link> and acknowledge the <Link className="cb-login-inline-link" href="/privacy">Privacy Policy</Link>.</p>}
              </div>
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
