import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    env: {
      // Explicitly set DB env vars for tests so the pg Pool initialises correctly.
      // Values are read from the local .env file; duplicated here to avoid
      // relying on dotenv being called before the pool module is loaded.
      DB_HOST: 'localhost',
      DB_PORT: '5432',
      DB_NAME: 'ogretmen_dosya_yonetimi',
      DB_USER: 'postgres',
      DB_PASSWORD: '1234',
    },
    coverage: {
      reporter: ['text', 'json', 'html'],
    },
  },
});
