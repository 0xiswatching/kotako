import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";

import { defineConfig } from "blume";
import { anthropic } from "blume/ai";
import { cloudflare } from "blume/deploy";
import { cloudflare as cloudflareRateLimit } from "blume/ratelimit";
import { openapi } from "blume/reference";
import { filesystem, githubReleases } from "blume/sources";

/**
 * While the site is being worked on, the world runs beside it under
 * Wrangler, on this port. Blume's own server runs this project's Worker as
 * well, for the docs' assistant and search, and that Worker passes on to
 * the world what is the world's to answer (src/server/site.ts), so that
 * there is one world and not two. Set `WORLD_PORT` to move it.
 */
const WORLD_PORT = process.env.WORLD_PORT ?? "8787";
const WORLD = `http://localhost:${WORLD_PORT}`;

/**
 * Whether the Worker has been started. It is kept on the process, and not in
 * this file, because Blume reads this file again each time it starts its
 * server over, and the Worker is to be started once.
 */
// SAFETY: anything may be kept on `globalThis`. This one field is ours, and
// only this file reads it or sets it.
const running = globalThis as { kotakoWorld?: boolean };

const startWorld = (): void => {
  if (running.kotakoWorld) {
    return;
  }

  running.kotakoWorld = true;
  // Wrangler will not start without the folder the built site goes in, and
  // on a fresh clone nothing has been built yet.
  mkdirSync("dist/client", { recursive: true });

  const world = spawn(
    "wrangler",
    [
      "dev",
      // The world alone, from its source. Naming the config keeps Wrangler
      // from running the last build in its place, and naming the entry
      // leaves out the site's server code, which Blume's own server runs.
      "--config",
      "wrangler.jsonc",
      "src/server/index.ts",
      "--port",
      WORLD_PORT,
      // The world is on this machine, and should know it. Left to itself,
      // Wrangler tells the Worker it is at the address it is deployed to,
      // where the keys that let anyone leave a gift here are refused.
      "--infer-origin-from-routes=false",
      "--show-interactive-dev-session=false",
    ],
    {
      // The world's settings for this machine come from `.dev.vars` and
      // nowhere else. Where there is no such file, Wrangler would look in
      // `.env` and in the shell this was started from, and a key for Claude
      // found there would give Kotako a real mind, and a bill, that nobody
      // asked for.
      env: { ...process.env, CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: "false" },
      stdio: ["ignore", "inherit", "inherit"],
    }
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

// Where the releases the changelog is made from are read from. Neither is
// shown anywhere on the site: the way to Kotako from here is its account on X.
const OWNER = "0xiswatching";
const REPOSITORY = "kotako";
const ACCOUNT = "https://x.com/kotakoworld";

export default defineConfig({
  agents: {
    // Guidance at the top of llms.txt: what this is, and where an agent
    // should start.
    llmsTxt: {
      details: [
        "Kotako is an autonomous octopus: an always-on AI creature living on a small simulated reef. These docs explain how the reef, the mind and the viewer work, and how to run a Kotako of your own on Cloudflare with Claude, through Anthropic's API.",
        "",
        "To run one locally, run `bun install` and then `bun run dev` in a copy of the code. With no keys set a scripted stand-in takes the mind's place, so it costs nothing to try. Start with the quickstart, and use the reference pages for the settings and the API.",
      ].join("\n"),
    },
  },

  // The docs' assistant. It reads ANTHROPIC_API_KEY when it is asked something:
  // the same key as the mind's, from `.dev.vars` or the Worker's secrets.
  ai: {
    assistant: {
      enabled: true,
      // The assistant answers for the docs. Only the mind speaks for Kotako.
      instructions:
        "You are the assistant for the Kotako docs. You are not Kotako. Never speak as Kotako, and never make up anything Kotako says, thinks or feels: everything Kotako says comes from Kotako's own mind on the reef.",
      provider: anthropic({ model: "claude-haiku-5-5" }),
      suggestions: [
        { icon: "brain", label: "How does Kotako decide what to do next?" },
        { icon: "rocket", label: "How do I run a Kotako of my own?" },
        { icon: "coins", label: "What does a day of Kotako cost?" },
      ],
      support: ACCOUNT,
    },
  },

  // What heads the changelog's page, and describes it where it is shared.
  changelog: {
    description:
      "Every release of Kotako, newest first: what changed on the reef and in the code that runs it, from the notes each release was published with.",
  },

  content: {
    sources: [
      // The docs, under docs/, are served at /docs. The island is a page of
      // its own (pages/index.astro) and owns "/".
      filesystem({ prefix: "docs", root: "docs" }),
      // The changelog, at /changelog: each release of the repository is an
      // entry of it, so the notes a release is published with are written once. While
      // the repository is private a build needs GITHUB_TOKEN to read them,
      // and without one the changelog is empty.
      githubReleases({
        // Every release, and not only the newest hundred.
        limit: 1000,
        owner: OWNER,
        prefix: "changelog",
        repo: REPOSITORY,
      }),
    ],
  },

  // A server build for Cloudflare Workers. Every page is still a plain
  // file, but the docs' assistant and search are answered by code, and a
  // docs page can be asked for as Markdown. Blume builds that code into the
  // Worker named in wrangler.jsonc, beside the world. Workers gives a build
  // no address for the site, so canonical links and the sitemap take it
  // from here.
  deployment: cloudflare({ site: "https://kotako.world" }),

  description:
    "Kotako is a little octopus that lives on a reef and decides what to do next. Come and watch.",

  // The foot of each docs page. It has no link to the repository: the way
  // to Kotako from here is its account on X.
  footer: {
    copyright: `© ${new Date().getFullYear()} Kotako. MIT licensed.`,
    links: [{ href: "/", label: "The reef" }],
    socials: { x: ACCOUNT },
  },

  integrations: [
    {
      hooks: {
        // Tells the Worker where the world is, in development only. A
        // build is told nothing, and its Worker answers for the world
        // itself.
        "astro:config:setup": ({ command, updateConfig }) => {
          if (command !== "dev") {
            return;
          }

          updateConfig({
            vite: {
              define: {
                "import.meta.env.KOTAKO_WORLD": JSON.stringify(WORLD),
              },
            },
          });
        },
        "astro:server:setup": startWorld,
      },
      name: "kotako-world",
    },
  ],

  // "Last updated" on each docs page, from the file's last commit.
  lastModified: "git",

  logo: { image: "/favicon.svg", text: "Kotako" },

  // Syntax highlighting: Shiki's Vitesse pair.
  markdown: {
    code: { theme: { dark: "vitesse-dark", light: "vitesse-light" } },
  },

  // The tabs across the top of the docs. The island's own pages have no such
  // header, so "World" is the way back to them. A tab also keeps its
  // section's pages to itself: the docs' sidebar lists neither the API's
  // requests nor the releases.
  navigation: {
    tabs: [
      { label: "World", path: "/" },
      { label: "Docs", path: "/docs" },
      { label: "API", path: "/api" },
      { label: "Changelog", path: "/changelog" },
    ],
  },

  // The assistant spends the key each time it is asked something, and
  // anyone can ask. Cloudflare counts each reader's questions, and stops at
  // ten a minute.
  rateLimit: cloudflareRateLimit({ requests: 10, window: 60 }),

  // The viewer was not written for the React Compiler, and is left as it is.
  react: { compiler: false },

  // The page that described the API by hand gave way to the reference.
  redirects: [{ from: "/docs/reference/api", to: "/api" }],

  // The API's reference, at /api: a page for each request in openapi.yaml.
  // Its pages sit under /api/ beside the world's own addresses, in a folder
  // for each of the spec's tags, and src/server/paths.ts says those folders
  // are the site's.
  //
  // The pages only describe. Left to itself Blume puts a "Try it" panel on
  // each, which sends the request from the page to the address in the spec,
  // and that is the live Kotako. It is off, so nothing is sent from the
  // reference and nobody is asked to type the admin secret into it.
  reference: [
    openapi({ playground: false, route: "/api", spec: "./openapi.yaml" }),
  ],

  // What the search box offers before anything is typed. Left to itself it
  // offers the first pages of the first sidebar, which with tabs is the
  // API's, on every page. These are the docs' own first pages, as before.
  search: {
    popular: [
      { href: "/docs", label: "Docs" },
      { href: "/docs/quickstart", label: "Quickstart" },
      { href: "/docs/reef/a-day", label: "A day on the reef" },
      { href: "/docs/reef/places", label: "The places" },
      { href: "/docs/reef/needs", label: "Needs, mood and energy" },
      { href: "/docs/reef/actions", label: "What Kotako can do" },
    ],
  },

  seo: {
    og: {
      // The docs' share cards, on the almanac's own page: plum ink on pale
      // paper. The viewer's pages are shared with a picture of Kotako
      // (public/og.png), set in pages/_viewer.astro.
      palette: {
        background: "#f8f1df",
        border: "#d9ccac",
        foreground: "#3d1c2e",
        muted: "rgb(61 28 46 / 0.7)",
      },
    },
    // JSON-LD: who is behind the site.
    organization: {
      logo: "/favicon.svg",
      name: "Kotako",
      sameAs: [ACCOUNT],
    },
    // twitter:site and twitter:creator on every docs page.
    x: { creator: "kotakoworld", handle: "kotakoworld" },
  },

  theme: {
    // The forest green of Kotako's prints by day, and by night the sea-green
    // the viewer's vials are filled with.
    accent: { dark: "#8fd9bf", light: "#285e48" },
    // The paper the viewer's pages are on by day. Night keeps Blume's own.
    background: { light: "#fbf6e8" },
  },

  title: "Kotako",
});
