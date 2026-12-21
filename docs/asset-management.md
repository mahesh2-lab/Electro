# Cirkit asset management

## Layout

- `public/art/` — runtime circuit illustrations and the compressed login artwork. Keep circuit SVGs and audio URLs stable because saved designs and the renderer can reference them.
- `public/showcase/` — lossless WebP screenshots. The PNG social preview is retained for social crawlers and the existing SEO URL.
- `public/assets/brand/` — Google and GitHub sign-in icons, with retained GitHub attribution. The Cirkit mark is `public/favicon.svg`.
- `public/audiofx/` — simulator sound effects.
- `src/lib/siteAssets.ts` — centralized presentation asset URLs and dimensions.
- `src/app/fonts.ts` — shared self-hosted Inter and JetBrains Mono declarations. The secondary monospace faces are loaded when needed rather than eagerly preloaded.
- `design-assets/legacy-kit/` — original design samples, unused UI icons, demo pages, effects, and related credits; not served or copied into Docker builds.
- `design-assets/originals/` — original screenshot PNGs, login art and the uncompressed smoke animation. Keep these source files when updating the generated assets.

## Maintenance

1. Add or replace originals in `design-assets/originals/` and update the shared presentation manifest if dimensions or names change.
2. Run `npm run assets:optimize` to generate lossless WebP derivatives and compact the smoke animation. This requires the Sharp package provided by the locked Next.js installation (use a normal `npm ci`, including optional dependencies). The optimizer checks visible pixels and exact decoded smoke paths before writing files.
3. Run `npm run assets:check` to verify literal runtime asset URLs exist and prevent accidentally publishing standalone demo HTML/JavaScript. Dynamic simulator references still require functional testing.
4. Run `npm run assets:audit` to refresh the public file hashes and production dependency license metadata in `docs/release-asset-inventory.json`. This is an inventory, not a provenance or licensing clearance; preserve original credits and review rights separately.
5. Run `npm run typecheck`, `npm test` and `npm run build` before deployment.

Production static URLs are mutable and receive short cache lifetimes; only Next.js-generated fingerprinted assets should be treated as immutable. API responses remain private and non-cacheable.

## Dependency updates

Run `npm outdated` against the npm registry from a network-enabled environment, review compatibility for major versions, update compatible packages with `npm update`, and verify the lockfile and test suite. Do not blindly upgrade Next.js, Better Auth, Prisma, React or simulator engines across breaking releases. Registry access was unavailable during this asset pass, so installed dependency versions and the lockfile were left intact.
