# Authentication setup

Cirkit uses Better Auth for password and OAuth authentication, and Resend's HTTPS email API. Add the following server-only environment variables to the existing `.env` (do not commit the values):

```dotenv
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
RESEND_API_KEY=
RESEND_FROM_EMAIL="Cirkit <auth@your-verified-domain.com>"
```

Keep `BETTER_AUTH_SECRET`, `DATABASE_URL`, and `BETTER_AUTH_URL` configured. Set `BETTER_AUTH_URL` to the public HTTPS origin in production (no `/api/auth` suffix). Restart the application after updating these variables. Provider buttons are disabled until both credentials for that provider are present.

## Google

Create a Web application OAuth client in Google Cloud Console and configure the consent screen. Add the exact redirect URI `https://YOUR_DOMAIN/api/auth/callback/google` (or `http://localhost:3000/api/auth/callback/google` for local development). Set the client ID and secret in `.env`.

## GitHub

Create an OAuth App in GitHub Developer Settings. Set the homepage URL to your app's origin and the authorization callback URL to `https://YOUR_DOMAIN/api/auth/callback/github`. Use a separate OAuth App with `http://localhost:3000/api/auth/callback/github` for local development. Better Auth requests profile and email access; no repository access is needed.

## Resend

Verify a sending domain in Resend, configure the required DNS records, and create a sending API key. Set `RESEND_FROM_EMAIL` to an address under that verified domain. Use a separate key for production. The default Resend test sender has delivery restrictions.

## Verification lifecycle

- Email signups first request a 16-character, single-use verification code. Only an expiring, hashed verification identifier is stored, not the submitted password or user account.
- The code expires in 10 minutes; the UI supports requesting another code. The server limits issuance and verification attempts. The limiter is per process; add a shared gateway or distributed limiter for a multi-replica deployment.
- Once the code is consumed, Better Auth creates the verified user and password credential. The client then signs in normally. Existing unverified password users receive a verification link on sign-in.
- Google and GitHub registrations require a verified provider email and acceptance of the current terms. OAuth users with an unverified provider email are rejected before a user is created.
- Social-only accounts confirm permanent account deletion with a single-use email code; password accounts retain password-confirmed deletion.
- The existing Prisma `Verification`, `User`, `Account` and `Session` models are used; no new migration is required.

After configuration, test both providers, email delivery, failed/expired codes, successful registration, and returning sign-in against your environment.
