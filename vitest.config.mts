import { defineConfig } from 'vitest/config';

// Run the tests in an unusual machine time zone (UTC-3:30 with daylight saving).
// The engine must compute every deadline in the entity's zone, never the
// machine's, so the results must not change with this setting.
process.env.TZ = 'America/St_Johns';

export default defineConfig({
  test: {
    include: ['src/**/__tests__/**/*.test.ts'],
    environment: 'node',
  },
});
