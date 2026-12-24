import { defineConfig } from 'vitest/config';

// Each test file starts its own Postgres in memory. That takes a while on a busy computer,
// so the files run one after another and get more time than usual.
export default defineConfig({
  test: { fileParallelism: false, hookTimeout: 120_000, testTimeout: 60_000 },
});
