import { defineConfig } from "vitest/config";

// The route tests run against the shared Supabase database, a network round trip or more per query. Files run one
// at a time: in parallel they timed out under the load and stepped on each other (two files running the expiry job
// at once sent each other's reminder mails). Generous timeouts for the same reason.
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    globalSetup: ["tests/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
});
