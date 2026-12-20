# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS dependencies
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*

ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci && npm run db:generate

FROM dependencies AS builder
COPY next.config.mjs postcss.config.mjs tsconfig.json devices.json ./
COPY src ./src
COPY public ./public
RUN npm run build

# Disposable Linux audit image; never used for the production web container.
FROM dependencies AS verification
COPY next.config.mjs postcss.config.mjs tsconfig.json vitest.config.ts eslint.config.mjs devices.json ./
COPY src ./src
COPY public ./public
RUN npx next typegen && npm run typecheck && npx eslint src

FROM dependencies AS compiler-bundle
COPY devices.json ./
COPY src ./src
COPY scripts/build-compiler-job.mjs ./scripts/build-compiler-job.mjs
RUN node scripts/build-compiler-job.mjs

FROM node:24-bookworm-slim AS compiler-job
WORKDIR /app

ARG ARDUINO_CLI_VERSION=1.6.0
ARG TARGETARCH
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    ARDUINO_CLI_PATH=/usr/local/bin/arduino-cli \
    ARDUINO_DIRECTORIES_DATA=/opt/arduino/data \
    ARDUINO_DIRECTORIES_USER=/opt/arduino/user \
    ARDUINO_UPDATER_ENABLE_NOTIFICATION=false \
    ARDUINO_METRICS_ENABLED=false

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl openssl \
    && rm -rf /var/lib/apt/lists/* \
    && case "${TARGETARCH}" in \
        amd64) cli_arch=64bit ;; \
        arm64) cli_arch=ARM64 ;; \
        *) echo "Unsupported Arduino CLI architecture: ${TARGETARCH}" >&2; exit 1 ;; \
    esac \
    && archive="arduino-cli_${ARDUINO_CLI_VERSION}_Linux_${cli_arch}.tar.gz" \
    && url="https://github.com/arduino/arduino-cli/releases/download/v${ARDUINO_CLI_VERSION}" \
    && curl -fsSL "${url}/${archive}" -o "/tmp/${archive}" \
    && curl -fsSL "${url}/${ARDUINO_CLI_VERSION}-checksums.txt" -o /tmp/arduino-checksums.txt \
    && (cd /tmp && grep -F "${archive}" arduino-checksums.txt | sha256sum -c -) \
    && tar -xzf "/tmp/${archive}" -C /usr/local/bin arduino-cli \
    && rm "/tmp/${archive}" /tmp/arduino-checksums.txt \
    && install -d -o node -g node /opt/arduino/data /opt/arduino/user

USER node

# Only the AVR board core is installed; no ESP32 or RP2040 toolchain.
RUN arduino-cli core update-index \
    && arduino-cli core install arduino:avr@1.8.6 \
    && arduino-cli core list

COPY --from=compiler-bundle --chown=node:node /app/dist/compiler-job.mjs /app/compiler-job.mjs
ENTRYPOINT ["node", "/app/compiler-job.mjs"]

# Full Linux integration tests only. Pico is not shipped in production.
FROM verification AS firmware-verification
COPY --from=compiler-job /usr/local/bin/arduino-cli /usr/local/bin/arduino-cli
COPY --from=compiler-job /opt/arduino /opt/arduino
ENV ARDUINO_CLI_PATH=/usr/local/bin/arduino-cli \
    ARDUINO_DIRECTORIES_DATA=/opt/arduino/data \
    ARDUINO_DIRECTORIES_USER=/opt/arduino/user \
    ARDUINO_UPDATER_ENABLE_NOTIFICATION=false \
    ARDUINO_METRICS_ENABLED=false
RUN arduino-cli core update-index --additional-urls https://github.com/earlephilhower/arduino-pico/releases/download/global/package_rp2040_index.json \
    && arduino-cli core install rp2040:rp2040@6.5.0 --additional-urls https://github.com/earlephilhower/arduino-pico/releases/download/global/package_rp2040_index.json

# Production application contains no native compiler or MCU toolchains.
FROM node:24-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*
COPY --from=builder --chown=node:node /app /app
COPY --chown=node:node scripts/moderate-community.mjs ./scripts/moderate-community.mjs
USER node
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0", "--port", "3000"]
