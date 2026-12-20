#!/usr/bin/env bash
# Execute inside WSL2/Linux as your normal user, with rootless Podman and Node 24.
# All writes are to disposable, uniquely named local resources; .env is never read.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
export LC_ALL=C
[[ "$(uname -s)" == Linux && "$(id -u)" != 0 ]] || { echo 'Run inside Linux/WSL as a non-root user.'; exit 1; }
for cmd in podman node openssl curl; do command -v "$cmd" >/dev/null || { echo "Missing $cmd"; exit 1; }; done
[[ "$(podman info --format '{{.Host.Security.Rootless}} {{.Host.CgroupVersion}}')" == 'true v2' ]] || { echo 'Rootless Podman and cgroup v2 required.'; exit 1; }
[[ "$(node -p 'Number(process.versions.node.split(".")[0]) >= 24')" == true ]] || { echo 'Node 24 or newer required.'; exit 1; }
id="cirkit-audit-$(openssl rand -hex 6)"
web="$id-web"; db="$id-db"; net="$id-net"; app_image="localhost/$id-app:1"; job_image="localhost/$id-job:1"; test_image="localhost/$id-test:1"
firmware_image="localhost/$id-firmware:1"
port="${CIRKIT_AUDIT_PORT:-33100}"; runner_port="${CIRKIT_AUDIT_COMPILER_PORT:-33400}"
runner_pid=''; password="$(openssl rand -hex 24)"; token="$(openssl rand -hex 32)"; auth_secret="$(openssl rand -hex 32)"
cleanup() {
  if [[ -n "$runner_pid" ]]; then kill "$runner_pid" 2>/dev/null || true; wait "$runner_pid" 2>/dev/null || true; fi
  podman rm -f -v "$web" "$db" >/dev/null 2>&1 || true
  podman network rm "$net" >/dev/null 2>&1 || true
  podman rmi "$app_image" "$job_image" "$test_image" "$firmware_image" >/dev/null 2>&1 || true
}
trap cleanup EXIT
failures=0
check() { local title="$1"; shift; echo "=== $title ==="; if "$@"; then echo "PASS: $title"; else echo "FAIL: $title"; failures=$((failures+1)); fi; }
case "$(uname -m)" in x86_64) arch=amd64;; aarch64) arch=arm64;; *) echo 'Unsupported architecture'; exit 1;; esac

# Do not use a checked-out Windows node_modules directory. Build Linux dependencies fresh.
check 'Linux source checks' podman build --target verification -t "$test_image" .
if podman image exists "$test_image"; then
  check 'Runtime dependency audit' podman run --rm "$test_image" npm audit --omit=dev --audit-level=high
  check 'Non-native unit and route regression tests' podman run --rm "$test_image" npx vitest run src --exclude '**/arduinoCompiler.test.ts' --exclude '**/avrBoardFirmwareFeatures.test.ts' --exclude '**/avrFirmwareHardwareBridge.test.ts' --exclude '**/rp2040Integration.test.ts'
fi
check 'Production app build' podman build --target runner -t "$app_image" .
check 'Pinned AVR job image' podman build --target compiler-job --build-arg "TARGETARCH=$arch" -t "$job_image" .
check 'Linux firmware test image (AVR and Pico)' podman build --target firmware-verification --build-arg "TARGETARCH=$arch" -t "$firmware_image" .
if podman image exists "$firmware_image"; then
  check 'Complete application tests including native firmware' podman run --rm "$firmware_image" npm test -- src
fi

if podman image exists "$job_image"; then
  # Check actual Linux isolation independently of the HTTP gateway.
  check 'Rootless job restrictions' podman run --rm --pull=never --network=none --http-proxy=false --read-only --read-only-tmpfs=false --cap-drop=ALL --security-opt=no-new-privileges --user=1000:1000 --memory=768m --cpus=1 --pids-limit=96 --timeout=110 --tmpfs=/tmp:rw,nosuid,nodev,noexec,size=256m,mode=1777 --entrypoint /bin/sh "$job_image" -ec 'test "$(id -u)" = 1000; test "$(ls /sys/class/net)" = lo; grep -Eq "^NoNewPrivs:[[:space:]]+1$" /proc/self/status; grep -Eq "^CapEff:[[:space:]]+0+$" /proc/self/status; test "$(cat /sys/fs/cgroup/memory.max)" = 805306368; test "$(cat /sys/fs/cgroup/pids.max)" = 96; set -- $(cat /sys/fs/cgroup/cpu.max); test "$1" = "$2"; ! touch /app/.audit-write-probe; touch /tmp/.audit-write-probe'
  MCU_COMPILER_IMAGE="$job_image" MCU_COMPILER_BIND=127.0.0.1 MCU_COMPILER_PORT="$runner_port" MCU_COMPILER_AUTH_TOKEN="$token" node scripts/compiler-runner.mjs &
  runner_pid=$!
  sleep 2
  check 'Authenticated real AVR compile and library denial' env CIRKIT_AUDIT_COMPILER_URL="http://127.0.0.1:$runner_port/v1/compile" MCU_COMPILER_AUTH_TOKEN="$token" node scripts/verify-compiler-runner.mjs
fi

if podman image exists "$app_image"; then
  db_url="postgresql://cirkit:$password@$db:5432/cirkit?schema=public"
  podman network create "$net" >/dev/null
  podman run -d --name "$db" --network "$net" -e POSTGRES_USER=cirkit -e "POSTGRES_PASSWORD=$password" -e POSTGRES_DB=cirkit postgres:16-alpine >/dev/null
  for _ in {1..60}; do if podman exec "$db" pg_isready -U cirkit -d cirkit >/dev/null; then break; fi; sleep 1; done
  check 'Migrate disposable database from scratch' podman run --rm --network "$net" -e "DATABASE_URL=$db_url" "$app_image" npm run db:migrate
  check 'Migration status' podman run --rm --network "$net" -e "DATABASE_URL=$db_url" "$app_image" npx prisma migrate status
  restore_probe() {
    podman exec "$db" pg_dump -U cirkit -d cirkit -Fc -f /tmp/cirkit-audit.dump &&
    podman exec "$db" createdb -U cirkit cirkit_restore &&
    podman exec "$db" pg_restore --exit-on-error -U cirkit -d cirkit_restore /tmp/cirkit-audit.dump &&
    podman run --rm --network "$net" -e "DATABASE_URL=postgresql://cirkit:$password@$db:5432/cirkit_restore?schema=public" "$app_image" npx prisma migrate status
  }
  check 'Fresh schema backup and restore rehearsal' restore_probe
  podman run -d --name "$web" --network "$net" -p "127.0.0.1:$port:3000" -e "DATABASE_URL=$db_url" -e "BETTER_AUTH_SECRET=$auth_secret" -e "BETTER_AUTH_URL=http://127.0.0.1:$port" -e ENABLE_SEARCH_INDEXING=false -e ENABLE_ESP32=false -e ENABLE_RP2040=false "$app_image" >/dev/null
  for _ in {1..60}; do if curl -fsS "http://127.0.0.1:$port/api/health" >/dev/null; then break; fi; sleep 1; done
  check 'Local production HTTP smoke' env CIRKIT_AUDIT_URL="http://127.0.0.1:$port" CIRKIT_AUDIT_DISPOSABLE_DB=1 node scripts/verify-launch-http.mjs
fi
echo "Automated gates failed: $failures"
echo 'Remaining manual gates: real browser accessibility/Lighthouse, asset provenance/legal review, actual Neon recovery, and VPS HTTPS/monitoring.'
exit "$((failures > 0))"
