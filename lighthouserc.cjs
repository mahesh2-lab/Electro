module.exports = {
  ci: {
    collect: {
      startServerCommand: 'npm run start -- --hostname 127.0.0.1 --port 3100',
      startServerReadyPattern: 'Ready',
      url: ['http://127.0.0.1:3100/', 'http://127.0.0.1:3100/arduino-simulator', 'http://127.0.0.1:3100/electronics-tutorials/ohms-law'],
      numberOfRuns: 3,
      settings: { onlyCategories: ['accessibility', 'performance', 'best-practices'], chromeFlags: '--no-sandbox' },
    },
    assert: {
      assertions: {
        'categories:accessibility': ['warn', { minScore: 0.95 }],
        'largest-contentful-paint': ['warn', { maxNumericValue: 2500 }],
        'cumulative-layout-shift': ['warn', { maxNumericValue: 0.1 }],
        'total-blocking-time': ['warn', { maxNumericValue: 200 }],
      },
    },
    upload: { target: 'filesystem', outputDir: './.next/lighthouse' },
  },
};
