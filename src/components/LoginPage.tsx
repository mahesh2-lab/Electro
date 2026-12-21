"use client";

import React, { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { authClient } from "../lib/auth-client";
import { BRAND_NAME } from "../lib/brand";
import { siteAssets } from "../lib/siteAssets";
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
  const [verificationChallenge, setVerificationChallenge] = useState("");
  const [verificationMessage, setVerificationMessage] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  const passwordInputRef = useRef<HTMLInputElement>(null);

  async function sendSignupCode() {
    const response = await fetch("/api/signup-verification", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim(), acceptedTermsVersion: LEGAL_VERSION, previousChallenge: verificationChallenge || undefined }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not send verification email.");
    if (typeof result.challenge !== "string") throw new Error("Could not start verification. Please try again.");
    setVerificationChallenge(result.challenge);
    setVerificationCode("");
    setVerificationMessage("Check your inbox and spam folder.");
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
    if (submitting || socialLoading) return;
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
    if (step === "verify" && !/^\d{6}$/.test(verificationCode)) {
      setErrorMsg("Enter the six-digit verification code.");
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const credentials = { email: trimmedEmail, password };
      let existingAccount = false;
      if (step === "signup") {
        await sendSignupCode();
        return;
      }
      if (step === "verify") {
        const signupData = { ...credentials, name: trimmedName, acceptedTermsVersion: LEGAL_VERSION, verificationCode, verificationChallenge };
        const result = await authClient.signUp.email(signupData);
        if (result.error) {
          if (result.error.code !== "VERIFIED_ACCOUNT_EXISTS") throw new Error(result.error.message || "Could not verify your email.");
          existingAccount = true;
        }
        setVerificationCode("");
        setVerificationChallenge("");
        setStep("password");
      }
      const { error } = await authClient.signIn.email(credentials);
      if (error) {
        if (error.code === "EMAIL_NOT_VERIFIED") {
          setStep("signup");
          setVerificationCode("");
          setVerificationChallenge("");
          setErrorMsg("Your email is not verified yet. Complete signup with your existing password to receive a six-digit code.");
        } else if (existingAccount) {
          setPassword("");
          setErrorMsg("Your email is verified and an account already exists. Sign in with your original password, or use the provider you registered with.");
        } else {
          setErrorMsg(error.message || "Invalid email or password.");
        }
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
          {...siteAssets.loginIllustration}
          alt=""
          preload
          unoptimized
          className="cb-login-art-img"
        />
      </div>

      <header className="cb-login-header">
        <Link href="/" className="cb-login-brand">
          <Image src={siteAssets.brand.mark} width={26} height={26} alt="" className="cb-login-brand-badge" />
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
                  disabled={submitting || Boolean(socialLoading)}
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
                    disabled={submitting || Boolean(socialLoading)}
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
                    disabled={submitting || Boolean(socialLoading)}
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
                    disabled={submitting || Boolean(socialLoading)}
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
                    disabled={submitting || Boolean(socialLoading)}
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
                    <input type="checkbox" checked={acceptedTerms} disabled={submitting || Boolean(socialLoading)} onChange={(event) => { setAcceptedTerms(event.target.checked); setErrorMsg(null); }} required />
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
                  Sign up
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
                <p className="cb-login-verify-sub">Enter the six-digit code sent to <strong>{email.trim()}</strong> to create your account.</p>
                <div className="cb-login-field">
                  <label htmlFor="cb-signup-code" className="cb-login-label">Verification code</label>
                  <input id="cb-signup-code" className={`cb-login-input cb-login-otp-input ${errorMsg ? "has-error" : ""}`} type="text" inputMode="numeric" autoComplete="one-time-code" autoFocus spellCheck={false} disabled={submitting} value={verificationCode} onChange={(e) => { setVerificationCode(e.target.value.replace(/\D/g, "").slice(0, 6)); setErrorMsg(null); }} maxLength={6} pattern="[0-9]{6}" required placeholder="000000" aria-invalid={Boolean(errorMsg)} />
                </div>
                {verificationMessage && <p className="cb-login-verify-sub" role="status">{verificationMessage}</p>}
                {errorMsg && <p className="cb-login-error" role="alert">{errorMsg}</p>}
                <LoadingButton type="submit" className="cb-login-primary-btn" loading={submitting} disabled={verificationCode.length !== 6} loaderVariant="inverse" loadingLabel="Verifying email.">Verify and create account</LoadingButton>
                <div className="cb-login-card-footer">
                  <button type="button" className="cb-login-inline-link" disabled={submitting} onClick={async () => { setSubmitting(true); setErrorMsg(null); setVerificationMessage(""); try { await sendSignupCode(); } catch (error) { setErrorMsg(error instanceof Error ? error.message : "Could not resend code."); } finally { setSubmitting(false); } }}>Resend code</button>
                  <span className="cb-login-footer-copy">Expires in 10 minutes</span>
                </div>
                <p className="cb-login-footer-copy">Already have an account? <Link className="cb-login-inline-link" href="/login">Sign in.</Link></p>
              </form>
            )}
            {(step === "email" || step === "signup" || (step === "password" && (socialEnabled.google || socialEnabled.github))) && (
              <div className="cb-login-social">
                <div className="cb-login-divider"><span>or continue with</span></div>
                {(["google", "github"] as const).map((provider) => (
                  <LoadingButton key={provider} className="cb-login-social-btn" loading={socialLoading === provider} disabled={submitting || Boolean(socialLoading) || !socialEnabled[provider]} onClick={() => void signInSocial(provider)} title={!socialEnabled[provider] ? "Not configured" : undefined}>
                    <Image src={siteAssets.brand[provider]} width={18} height={18} alt="" />
                    Continue with {provider === "google" ? "Google" : "GitHub"}
                  </LoadingButton>
                ))}
                {step !== "signup" && <p className="cb-login-footer-copy">By continuing with a provider, you agree to the <Link className="cb-login-inline-link" href="/terms">Terms</Link> and acknowledge the <Link className="cb-login-inline-link" href="/privacy">Privacy Policy</Link>.</p>}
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
            {...siteAssets.loginIllustration}
            alt=""
            unoptimized
            className="cb-login-mobile-art-img"
          />
        </div>
      </main>
    </div>
  );
};
