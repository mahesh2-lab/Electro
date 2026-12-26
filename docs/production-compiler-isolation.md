# Production compiler isolation

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a8fe4acb9c3d584b3c466e248ed8489bc057441f4721f107ba3ef50e6958faec -->

Both web compile routes require an authenticated isolated runner in every environment, including local development. If the runner is missing, misconfigured, or unreachable, compilation returns HTTP 503. For local development, start the isolated runner as described below and set `MCU_COMPILER_RUNNER_URL` and `MCU_COMPILER_AUTH_TOKEN` in the app environment.

<!-- /coderabbit-ai-generated:v1 -->

## Architecture

```text
Browser -> authenticated Next.js API -> private authenticated runner
                                            |
                                            v
                               one rootless Podman container/job
                               (no network, no host mounts, disposable)
```

The application container is built from the Dockerfile's `runner` target and does not contain Arduino CLI. The `compiler-job` target contains the AVR toolchain and a bundled stdin/stdout job entry point, not the web server or database configuration.

The host runner must execute as a dedicated unprivileged Linux user with rootless Podman and cgroup v2 resource limits functioning. Never mount a Docker or Podman socket into the application, and never run the runner as root.

## Configure on the VPS

1. Install Node.js 24 and rootless Podman on the Linux compiler host. Verify `podman info` shows rootless operation and cgroup v2 with CPU, memory and process constraints available.
2. Under that dedicated user, build the job image:

   ```sh
   podman build --target compiler-job --build-arg TARGETARCH=amd64 -t localhost/cirkit-compiler-job:1 .
   ```

   Use `TARGETARCH=arm64` on ARM64. The build downloads the existing pinned Arduino CLI and AVR core, checks the CLI archive checksum, and bundles the existing compiler implementation.

3. Generate a strong unique runner token (for example, `openssl rand -hex 32`). Store it in the runner service's protected environment and in the application runtime environment. Do not commit it or put it in the compiler image.
4. Configure the runner service with `MCU_COMPILER_AUTH_TOKEN`, `MCU_COMPILER_IMAGE=localhost/cirkit-compiler-job:1`, `MCU_COMPILER_PORT=3400` and a bind address reachable only from the application. For same-host Docker, the host-gateway address can be determined with:

   ```sh
   docker network inspect bridge --format '{{(index .IPAM.Config 0).Gateway}}'
   ```

   Set `MCU_COMPILER_BIND` to the actual appropriate private host address. The default is loopback. Restrict port 3400 with firewall rules to the application network; do not publish it on a public interface. For a separate compiler host, use authenticated HTTPS or an encrypted private network. Run the service under the dedicated user:

   ```sh
   node scripts/compiler-runner.mjs
   ```

   Use a user-level service manager for production persistence. The runner needs only its own token and image configuration, never the app's .env, database URL, or Better Auth secret.

5. In the application runtime `.env`, configure:

   ```dotenv
   MCU_COMPILER_RUNNER_URL=http://host.docker.internal:3400
   MCU_COMPILER_AUTH_TOKEN=<same strong token>
   ENABLE_ESP32=false
   ENABLE_RP2040=false
   BETTER_AUTH_URL=https://<your-production-domain>
   ```

   Use the correct production URL for your server. The token authenticates the private HTTP hop; do not send it across an untrusted network. The Docker Compose file maps the host-gateway hostname on Linux.

6. Deploy the application:

   ```sh
   docker compose -f docker-compose.prod.yml up -d --build
   ```

## Limitations and release verification

- The included job image supports AVR boards only. ESP32 and Pico beta flags remain; they need independently installed and tested isolated toolchains before enabling them in production.
- Runtime library downloads are disabled. Only the baked AVR core and correctly preinstalled libraries work. Add reviewed, version-pinned libraries at image-build time instead of permitting arbitrary runtime downloads.
- Limits: 2 active jobs, one active compilation per application account, 8 requests per minute per account, 768 MiB memory, one CPU, 96 processes, 256 MiB temporary workspace, and a 110-second container timeout. Application rate limits are in-memory per process; configure a shared rate limiter before scaling horizontally.
- Test an ordinary AVR compile and compile failure, unauthorized runner requests (401), absent runner (503), job timeout/removal, memory limits, network denial, unsupported libraries, and no access to app environment/files. Verify no leaked containers with `podman ps -a`.
- Verify API-origin checks through the deployed HTTPS domain and the browser editor. The baseline CSP blocks framing, objects, and cross-origin forms; a strict script/worker CSP needs a separate compatibility test for Next.js and Monaco.
- Container execution has not been validated in the Windows development sandbox. Do not open the public compiler until the Linux smoke and isolation tests pass.
