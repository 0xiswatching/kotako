import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        // The world, the heartbeat, the stand-in mind, the viewer's own sums
        // and the Agents API test are plain TypeScript, so their tests run in
        // Node.
        test: {
          environment: "node",
          include: [
            "test/world/**/*.test.ts",
            "test/server/**/*.test.ts",
            "test/client/**/*.test.ts",
            "test/spike/**/*.test.ts",
            "test/admin/**/*.test.ts",
          ],
          name: "unit",
        },
      },
      {
        // The Durable Object is tested inside the Workers runtime. The clock
        // is pinned to real time and the mind to the stand-in, whatever a
        // local .dev.vars has set, so that no test can spend money. The
        // admin secret is one made up for the tests. The world is tested
        // alone, from its own entry: the deployed one also carries the
        // site's server code, which only a build of the site can put
        // together.
        plugins: [
          cloudflareTest({
            main: "./src/server/index.ts",
            miniflare: {
              bindings: {
                ADMIN_SECRET: "a-secret-only-the-tests-know",
                CLOCK_SCALE: "1",
                MIND_MODEL: "none",
                OPENAI_API_KEY: "",
              },
            },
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
