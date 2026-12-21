import { defineConfig } from 'vitest/config';

/** Balance runs are slow and print tables, so they stay out of `npm test`; run `npm run balance`. */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tools/balance/**/*.sim.ts'],
  },
});
