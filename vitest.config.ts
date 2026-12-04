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
    ],
  },
});
