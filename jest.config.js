'use strict';

/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/src/__tests__/**/*.test.ts'],
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/__tests__/**',
    '!src/index.ts',
    '!src/bot.ts',   // integration orchestrator — requires live Baileys/WhatsApp socket
  ],
  // Thresholds set below current actuals (Stmts 82%, Branch 75%, Funcs 73%, Lines 83%)
  // to accommodate untestable Windows-native functions in zoomHandler.ts
  // (launchZoom and moveZoomWindowOffScreen execute real exec/PowerShell).
  coverageThreshold: {
    global: {
      statements: 70,
      branches: 65,
      functions: 60,
      lines: 70,
    },
  },
};
