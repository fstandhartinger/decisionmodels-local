import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  esbuild: { jsx: "automatic" },
  resolve: { alias: { "@": path.resolve(__dirname) } },
  test: { environment: "node", env: { SELF_RUN_FEED_URL: "" }, include: ["tests/**/*.test.ts"] }
});
