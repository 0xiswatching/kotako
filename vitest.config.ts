import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        // The world is pure TypeScript, so its tests run in plain Node.
        test: {
          environment: "node",
          include: ["test/world/**/*.test.ts"],
          name: "world",
        },
      },
    ],
  },
});
