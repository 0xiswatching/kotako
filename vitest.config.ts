import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        // The world, the heartbeat and the stand-in mind are plain
        // TypeScript, so their tests run in Node.
        test: {
          environment: "node",
          include: ["test/world/**/*.test.ts", "test/server/**/*.test.ts"],
          name: "unit",
        },
      },
      {
        // The Durable Object is tested inside the Workers runtime. The clock
        // is pinned to real time, whatever a local .dev.vars has set it to.
        plugins: [
          cloudflareTest({
            miniflare: { bindings: { CLOCK_SCALE: "1" } },
            wrangler: { configPath: "./wrangler.jsonc" },
          }),
        ],
        test: {
          include: ["test/agent/**/*.test.ts"],
          name: "agent",
        },
      },
    ],
  },
});
