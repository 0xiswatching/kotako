/**
 * Finishes a build of the site, which `blume build` leaves two things short
 * of a Worker that can be run and deployed. Run by `bun run build`.
 *
 * The Durable Object's class. Blume ends a build by writing a small Worker
 * of its own in front of this project's (dist/server/blume-worker.mjs). It
 * answers a few things itself, such as a docs page asked for as Markdown,
 * and hands the rest on. But it passes on only what the Worker answers, not
 * what else the Worker exports, and Cloudflare looks for a Durable Object's
 * class on the entry it is given. Without it a deploy is refused.
 *
 * The settings for this machine. A build copies `.dev.vars` beside the built
 * Worker, where `bun run preview` reads it, but copies only the secrets. The
 * rest is copied here, so that a preview keeps the clock and the mind that
 * development has: `MIND_MODEL=none` left behind would be a real mind, and a
 * bill, that nobody asked for. Nothing in the file is deployed.
 */
import { copyFile, readFile, writeFile } from "node:fs/promises";

const BUILT = "dist/server";
const CONFIG = `${BUILT}/wrangler.json`;
const WRAPPER = "blume-worker.mjs";
const CLASS = "CreatureAgent";
const SETTINGS = ".dev.vars";

/** The line the wrapper brings this project's Worker in with. */
const BRINGS_IN = /^import server from (?<from>"[^"\n]+");$/mu;

const config: { main?: string } = JSON.parse(await readFile(CONFIG, "utf-8"));

const exportWorld = async (): Promise<string> => {
  if (config.main !== WRAPPER) {
    // Blume wrote no Worker of its own, so the entry is this project's.
    return `The built Worker's entry is ${config.main ?? "not set"}: nothing to add.`;
  }

  const path = `${BUILT}/${WRAPPER}`;
  const source = await readFile(path, "utf-8");
  const from = BRINGS_IN.exec(source)?.groups?.from;

  if (from === undefined) {
    throw new Error(
      `${path} no longer brings the Worker in as it did, so ${CLASS} cannot be exported from it. Read it, and bring scripts/finish-build.ts up to date.`
    );
  }

  const line = `export { ${CLASS} } from ${from};`;

  if (source.includes(line)) {
    return `${path} already exports ${CLASS}.`;
  }

  await writeFile(path, `${source.trimEnd()}\n\n${line}\n`, "utf-8");

  return `Exported ${CLASS} from ${path}.`;
};

const carrySettings = async (): Promise<string> => {
  try {
    await copyFile(SETTINGS, `${BUILT}/${SETTINGS}`);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return `No ${SETTINGS} here: a preview runs on the settings in wrangler.jsonc.`;
    }

    throw error;
  }

  return `Copied ${SETTINGS} to ${BUILT}, for a preview to read.`;
};

process.stdout.write(`${await exportWorld()}\n${await carrySettings()}\n`);
