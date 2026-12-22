/** Public presentation assets; device art stays in the simulator registry. */
export const siteAssets = {
  brand: {
    mark: "/favicon.svg",
    github: "/assets/brand/github.svg",
    google: "/assets/brand/google.svg",
  },
  loginIllustration: { src: "/art/login-circuit-raccoon.webp", width: 1024, height: 576 },
  showcase: {
    circuitLive: { src: "/showcase/circuit-live-v2.webp", width: 1920, height: 1200 },
    schematic: { src: "/showcase/schematic-view-v2.webp", width: 1920, height: 1200 },
    components: { src: "/showcase/component-list-v2.webp", width: 1920, height: 1200 },
    library: { src: "/showcase/dashboard-view-v2.webp", width: 1920, height: 1200 },
    socialPreview: { src: "/showcase/circuit-live-v2.png", width: 1920, height: 1200 },
    build: [
      "/showcase/build-01.webp",
      "/showcase/build-02.webp",
      "/showcase/build-03.webp",
      "/showcase/build-04.webp",
      "/showcase/build-05.webp",
      "/showcase/build-06.webp",
    ],
  },
} as const;
