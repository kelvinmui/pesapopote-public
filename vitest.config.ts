import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "server/**/*.test.ts"],
    // Live Testnet suites (wallet provisioning + submissions) need minutes.
    testTimeout: 180_000,
    coverage: {
      reporter: ["text", "json", "html"],
    },
  },
});
