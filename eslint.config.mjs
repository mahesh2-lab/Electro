import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

const __dirname = dirname(fileURLToPath(import.meta.url));

const eslintConfig = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    ignores: [
      '.next/**', 'out/**', 'dist/**', 'next-env.d.ts',
      'design-assets/**', // Archived design sources are not application code.
      // Arduino packages and the generated WASM bindings ship with their toolchains.
      '.mcu-toolchain-cache/**',
      'src/simulation/microcontrollers/esp32/vendor/esp_emu.js',
    ],
  },
  {
    settings: {
      next: {
        rootDir: __dirname,
      },
    },
  },
];

export default eslintConfig;
