import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";

import { defineConfig } from "blume";
import { filesystem } from "blume/sources";

/**
 * While the site is being worked on, the Worker runs beside it under
 * Wrangler, on this port, and Blume's own server passes on to it what is the
 * Worker's to answer. Set `WORLD_PORT` to move it.
 */
const WORLD_PORT = process.env.WORLD_PORT ?? "8787";
const WORLD = `http://localhost:${WORLD_PORT}`;

/**
 * Whether the Worker has been started. It is kept on the process, and not in
 * this file, because Blume reads this file again each time it starts its
 * server over, and the Worker is to be started once.
 */
const running = globalThis as { pikkuWorld?: boolean };

const startWorld = (): void => {
  if (running.pikkuWorld) {
    return;
  }
  running.pikkuWorld = true;
  // Wrangler will not start without the folder the built site goes in, and
  // on a fresh clone nothing has been built yet.
  mkdirSync("dist", { recursive: true });

  const world = spawn(
    "wrangler",
    ["dev", "--port", WORLD_PORT, "--show-interactive-dev-session=false"],
    { stdio: ["ignore", "inherit", "inherit"] }
  );
  world.once("error", (error) => {
    process.stderr.write(`The Worker could not be started: ${error.message}\n`);
  });
  world.once("exit", (code) => {
    if (code !== null && code !== 0) {
      process.stderr.write(
        `The Worker stopped (exit code ${code}), so the island has nothing to show. Is port ${WORLD_PORT} taken?\n`
      );
    }
  });
  process.once("exit", () => {
    world.kill();
  });
};

export default defineConfig({
  content: {
    // The docs, under docs/, are served at /docs. The island is a page of
    // its own (pages/index.astro) and owns "/".
    sources: [filesystem({ prefix: "docs", root: "docs" })],
  },

  // Workers gives a build no address for the site, so canonical links and
  // the sitemap take it from here.
  deployment: { site: "https://pikku.world" },

  description:
    "Pikku is a capybara living on a small island and deciding what to do next. Come and watch.",

  // The repository link in the docs' footer, and each page's link to its
  // source.
  github: {
    owner: "haydenbleasel",
    repo: "pikku",
  },

  integrations: [
    {
      hooks: {
        // The Worker answers `/agents/` (the live connection to the world)
        // and `/api/`, but for the docs' own JSON, which Blume serves.
        "astro:config:setup": ({ command, updateConfig }) => {
          if (command !== "dev") {
            return;
          }
          updateConfig({
            vite: {
              server: {
                proxy: {
                  "/agents": { target: WORLD, ws: true },
                  "^/api/(?!docs/)": { target: WORLD },
                },
              },
            },
          });
        },
        "astro:server:setup": startWorld,
      },
      name: "pikku-world",
    },
  ],

  // "Last updated" on each docs page, from the file's last commit.
  lastModified: "git",

  logo: { image: "/favicon.svg", text: "Pikku" },

  // The viewer was not written for the React Compiler, and is left as it is.
  react: { compiler: false },

  seo: {
    og: {
      // Share cards on the almanac's own page: plum ink on pale paper.
      palette: {
        background: "#fff2cf",
        border: "#d7c79c",
        foreground: "#482434",
        muted: "rgb(72 36 52 / 0.7)",
      },
      // The viewer's pages have no front matter to take a name from.
      titles: {
        "/": "Pikku’s World",
        "/brain": "Who Pikku is",
      },
    },
  },

  theme: {
    // The almanac's forest green by day and the jade of its gauges by night.
    accent: { dark: "#06a56d", light: "#285e48" },
  },

  title: "Pikku",
});
