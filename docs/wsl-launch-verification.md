# Cirkit release verification in WSL

Intended public origin: `https://cirkit.heymahesh.in`. The audit does not change DNS, the existing `.env`, or any live Neon records.

## 1. Run the isolated release rehearsal

Open your normal Ubuntu/WSL2 terminal (not an administrator/root shell). Install Node 24, rootless Podman with cgroup v2, curl and OpenSSL using your distribution/vendor's official installation instructions. Ensure Podman can run a rootless container. Then run:

```bash
cd /mnt/c/Users/azure/Documents/projects/Electro
bash -n scripts/verify-launch-wsl.sh
bash scripts/verify-launch-wsl.sh 2>&1 | tee cirkit-wsl-audit.log
```

Check the printed PASS/FAIL lines and final exit result (`set -o pipefail` before piping if using it in automation). The script builds clean Linux images, runs source checks and dependency audits, tests full native firmware (including a test-only Pico toolchain), verifies rootless AVR restrictions and real compilation, applies migrations to a unique local PostgreSQL container, backs up and restores that schema to another disposable database, and checks the production HTTP server. It uses temporary local credentials and no existing `.env` file. Images are built from scratch with the lockfile; large toolchain downloads can take time. The test-only Pico image is not part of the app or production AVR job image.

## 2. Production Neon verification (separate from the rehearsal)

In the Neon console identify your project region, recovery history window, backup availability and the production branch. Create a separate staging branch or dedicated staging project with synthetic data; do not expose a copy of real customer data publicly. Confirm the connection target and backup before running `npm run db:migrate` against that staging connection, then `npx prisma migrate status`. Record the result. Rehearse a restore to a disposable target and verify row counts and account/project operations. Do not restore the production root merely to test recovery. See [Neon instant restore](https://neon.com/docs/postgres/backup-restore/branch-restore).

## 3. Production origin and monitoring

Set `BETTER_AUTH_URL=https://cirkit.heymahesh.in` in the **production** environment only after DNS and the TLS reverse proxy are ready. Keep `ENABLE_SEARCH_INDEXING=false` until legal and operational review is complete. Point your Nginx HTTPS virtual host to `127.0.0.1:3100`, forward Host and X-Forwarded-Proto, and block public access to `/api/health`; the container uses it directly. Use the private compiler gateway described in `production-compiler-isolation.md`. Monitor the public homepage's HTTPS availability and TLS expiry externally and the application's database-aware readiness locally. Configure host disk/memory/CPU alerts and compiler service failure alerts; test notifications and record who receives them. Configure automatic recovery only after testing failure behavior. Run the live smoke checks with two disposable accounts and confirm signup without age information, terms acceptance, account export/deletion, and project isolation.

## 4. Browser validation

Public signup, homepage and privacy routes were responsive at 320, 375, 768 and 1280px in the local production browser. Signup inputs had accessible labels and the 13–17 selection showed an explanatory notice instead of collecting personal data. The local test used a disconnected dummy database intentionally. Authenticated workbench accessibility, keyboard/screen-reader flows, real production network/cookie inspection and Lighthouse remain staging release gates. In Chrome DevTools run Lighthouse on mobile and desktop with a clean session; save actual results, review serious accessibility failures and performance budgets, and retest after fixing them.

## 5. Licensing and policy review

The owner confirmed that assets are original or licensed, and will provide provenance. `release-asset-inventory.json` records public-file hashes and package license metadata; match each asset to its source, author, license, permission and required attribution. In particular review embedded SVGs, audio and vendor code, which are not covered solely by npm license metadata. Store license text and required notices before distribution. Verify the actual Neon region, hosting region, log and backup retention, deletion and grievance handling practices, and cookie/network trace; then have the policy wording reviewed and approved. The [Indian DPDP Act commencement notification](https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf) and [2025 rules](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf) phase in requirements; a qualified reviewer should confirm applicability, timing and any other jurisdictions. Age selection and under-18 blocking have been removed at the owner request; verified parental consent remains unimplemented. Confirm applicable child privacy and consent requirements before making registration publicly available.
