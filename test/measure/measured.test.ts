import { describe, expect, it } from "bun:test";
import { globSync } from "node:fs";
import path from "node:path";

/**
 * Bun counts only the files its tests load, so a file that no test loaded
 * would be held to nothing at all. Every file of the code is loaded here,
 * which holds it to the threshold with the rest: a new file with no test of
 * its own fails the run.
 *
 * The files named below are the ones left out, each lot with why. Nothing
 * here measures them.
 */
interface Outside {
  why: string;
  files: readonly string[];
}

const OUTSIDE: readonly Outside[] = [
  {
    files: [
      "src/server/creature-agent.ts",
      "src/server/db/*.ts",
      "src/server/index.ts",
    ],
    why: "The Durable Object, its storage and its Worker. They are tested inside workerd, by test/agent/, where nothing is measured.",
  },
  {
    files: ["src/server/site.ts", "scripts/spike/worker.ts"],
    why: "Workers that only the Workers runtime can load.",
  },
  {
    files: [
      "src/**/*.tsx",
      "src/client/admin/use-admin.ts",
      "src/client/hud/use-beside.ts",
      "src/client/hud/use-panel.ts",
      "src/client/live/use-now.ts",
      "src/client/live/use-page.ts",
      "src/client/live/use-pikku.ts",
    ],
    why: "The viewer's components, and the hooks that keep them fed. They need a page to be drawn on.",
  },
  {
    files: [
      "src/client/scene/life.ts",
      "src/client/scene/mirror.ts",
      "src/client/scene/picture.ts",
      "src/client/scene/stage.ts",
    ],
    why: "What draws the island with the graphics card, or words on a canvas. They need a browser.",
  },
  {
    files: [
      "src/client/sound/engine.ts",
      "src/client/sound/render.worker.ts",
      "src/client/sound/sound.ts",
    ],
    why: "What plays the island's sound. It needs a browser's audio.",
  },
  {
    files: [
      "scripts/admin.ts",
      "scripts/finish-build.ts",
      "scripts/spike-agents-api.ts",
    ],
    why: "What is run from a terminal. Each begins its work as soon as it is loaded.",
  },
];

const PATTERNS = OUTSIDE.flatMap(({ files }) => files);

const outside = new Set(PATTERNS.flatMap((pattern) => globSync(pattern)));

const CODE = ["src/**/*.ts", "src/**/*.tsx", "scripts/**/*.ts"];

const measured = CODE.flatMap((pattern) => globSync(pattern)).filter(
  (file) => !(outside.has(file) || file.endsWith(".d.ts"))
);

describe("what the tests are measured against", () => {
  it("is every file of the code but those that cannot be measured here", async () => {
    const loaded = await Promise.all(
      measured.map((file) => import(path.resolve(file)))
    );

    expect(measured.length).toBeGreaterThan(100);
    expect(loaded).toHaveLength(measured.length);
  });

  it("leaves out only files that are there, each lot with a reason", () => {
    const gone = PATTERNS.filter((pattern) => globSync(pattern).length === 0);
    const unexplained = OUTSIDE.filter(({ why }) => why.trim() === "");

    expect(gone).toStrictEqual([]);
    expect(unexplained).toStrictEqual([]);
  });
});
