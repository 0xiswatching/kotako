import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// Everything that is plain TypeScript is tested with `bun test`. What is
// here is the Durable Object, which is tested inside the Workers runtime.
// The clock is pinned to real time and the mind to the stand-in, whatever a
// local .dev.vars has set, so that no test can spend money. The admin secret
// is one made up for the tests. The world is tested alone, from its own
// entry: the deployed one also carries the site's server code, which only a
// build of the site can put together.
export default defineConfig({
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
    // Bun cannot measure what runs inside workerd, so with --coverage these
    // are measured here: the Durable Object, its storage and its Worker.
    coverage: {
      include: [
        "src/server/creature-agent.ts",
        "src/server/db/*.ts",
        "src/server/index.ts",
      ],
      provider: "istanbul",
      reporter: ["text"],
    },
    include: ["test/agent/**/*.test.ts"],
  },
});
