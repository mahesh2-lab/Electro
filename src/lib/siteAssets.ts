/** Public presentation assets; device art stays in the simulator registry. */
export const siteAssets = {
  brand: {
    mark: "/favicon.svg",
    github: "/assets/brand/github.svg",
    google: "/assets/brand/google.svg",
  },
  loginIllustration: { src: "/art/login-circuit-raccoon.webp", width: 1024, height: 576 },
  showcase: {
    circuitLive: { src: "/showcase/circuit-live.webp", width: 2880, height: 1800 },
    schematic: { src: "/showcase/schematic-view.webp", width: 2880, height: 1800 },
    components: { src: "/showcase/component-list.webp", width: 2880, height: 1800 },
    library: { src: "/showcase/admin-registry.webp", width: 2880, height: 1800 },
    socialPreview: { src: "/showcase/circuit-live.png", width: 2880, height: 1800 },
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
