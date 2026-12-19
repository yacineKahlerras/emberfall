// Vitest setup for the unit tests in tests/unit: pure game logic only, run in Node without WebGL or Rapier.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
