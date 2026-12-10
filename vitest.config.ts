import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

/**
 * What a test's Worker is told when it asks for anything over the network.
 * Nothing it asks for leaves the machine, whatever a test forgets to do.
 */
const refuse = (request: { url: string }): Response =>
  new Response(`The tests may not reach the network: ${request.url}`, {
    status: 403,
  });

// The clock is pinned to real time, whatever a local .dev.vars has set, and
// the admin secret is one made up for the tests. So is the name Kotako is to
// have on X.
const BINDINGS = {
  ADMIN_SECRET: "a-secret-only-the-tests-know",
  CLOCK_SCALE: "1",
  // No coin, whatever `wrangler.jsonc` names: a reef with one asks Solana
  // about it, and no test's Worker may reach the network.
  COIN_MINT: "",
  // And no wallet to send a shell from, whatever a local .dev.vars has set:
  // a test that sends one gives its world a wallet only the tests have.
  SHELL_WALLET_SECRET_KEY: "",
  X_HANDLE: "kotako_world",
};

// The mind is pinned to the stand-in and there is no key, whatever a local
// .dev.vars has set, so that no test can spend money.
//
// This is the lot that takes itself to have an app at X, so that signing in,
// posting and reading what is written to Kotako are tested. The app is made
// up, and what it shows X for a secret is not one. A world that signs in is
// given a pretend X to talk to (`test/fake-x-api.ts`), and one that is given
// none is refused the network like anything else.
const STAND_IN = {
  MIND_MODEL: "none",
  ANTHROPIC_API_KEY: "",
  X_CLIENT_ID: "kotakos-app",
  X_CLIENT_SECRET: "not-a-secret-the-tests-made-it-up",
};

// A world that takes itself to have a key, so that what it builds to talk to
// Claude is built and tested. The key is not one. Each test gives its world
// a pretend API in place of the real one, and a world that is given none is
// refused like anything else that asks for the network. The mind and each
// job beside it are on a model a price is known for, and on one of their own
// as far as the models go round, so that a test can tell which was asked.
const KEYED = {
  ANTHROPIC_API_KEY: "not-a-key-the-tests-made-it-up",
  JUDGE_MODEL: "claude-fable-5-2",
  MAKER_MODEL: "claude-sonnet-5-5",
  MIND_MODEL: "claude-haiku-5-5",
  READER_MODEL: "claude-opus-5-5",
  SLEEP_MODEL: "claude-sonnet-5-5",
  // This lot has a coin, so that reading it is tested. Each test that reads
  // it gives its world a pretend Solana to ask (`test/fake-solana-rpc.ts`),
  // at an address that is nowhere.
  COIN_MINT: "82sxdXNCc8dN7xeUNLxbbeNMnAg2NRi57oVxPEjspump",
  COIN_TREASURY: "Amd35u2od7rTkDELabxAZY6uiXHV2BmffPG2WVyhtako",
  SOLANA_RPC_URL: "https://solana.test/",
  // This lot has no app at X, whatever a local .dev.vars has set: it is the
  // Kotako most people run, which knows nothing of X.
  X_CLIENT_ID: "",
  X_CLIENT_SECRET: "",
};

// The world is tested alone, from its own entry: the deployed one also
// carries the site's server code, which only a build of the site can put
// together.
const world = (bindings: Record<string, string>) =>
  cloudflareTest({
    main: "./src/server/index.ts",
    miniflare: {
      bindings: { ...BINDINGS, ...bindings },
      outboundService: refuse,
    },
    wrangler: { configPath: "./wrangler.jsonc" },
  });

// Vitest keeps what it has transformed on disk, and by default the two lots
// below would share one copy of each file, since nothing in the copy's name
// tells them apart. A lot that asks for a file while the other is still
// saving it is handed the code and never the map back to its source lines,
// so its share of the coverage is counted as lines of its own: every test
// passes and the run fails for a file not wholly run. Each lot keeps a copy
// of its own, and neither is ever handed the other's.
const cacheFor = (name: string): string => `node_modules/.vitest-cache/${name}`;

// Everything that is plain TypeScript is tested with `bun test`. What is
// here is the Durable Object, which is tested inside the Workers runtime, in
// two lots that differ only in what the Worker is told it has.
export default defineConfig({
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
      // As for everything Bun measures: every line and every function of
      // each file, or the run fails.
      thresholds: { functions: 100, lines: 100, perFile: true },
    },
    projects: [
      {
        plugins: [world(STAND_IN)],
        test: {
          fsModuleCachePath: cacheFor("stand-in"),
          include: ["test/agent/*.test.ts"],
          name: "stand-in",
        },
      },
      {
        plugins: [world(KEYED)],
        test: {
          fsModuleCachePath: cacheFor("keyed"),
          include: ["test/agent/keyed/*.test.ts"],
          name: "keyed",
        },
      },
    ],
  },
});
