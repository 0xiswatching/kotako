/**
 * Which Pikku the admin commands ask, and with what secret. The secret only
 * ever goes to the address it was meant for, and never over a connection
 * that anyone between here and there could read.
 */

/** The settings the commands read, from the environment or from a file. */
export interface Settings {
  /** The admin secret of the Pikku being asked. */
  ADMIN_SECRET?: string;
  /** Where that Pikku is. */
  PIKKU_URL?: string;
  /** The port the world is on, on this machine. */
  WORLD_PORT?: string;
}

/** The file of settings for the Pikku on this machine. */
export const LOCAL_FILE = ".dev.vars";

/** The file of settings for a deployed Pikku. Git ignores it. */
export const LIVE_FILE = ".env.live";

/** The port the world is on unless it has been moved. */
const WORLD_PORT = "8787";

/** What was asked of the commands about where to send them. */
export interface Asked {
  /** The address given with `--to`, if one was. */
  to: string | undefined;
  /** Whether the deployed Pikku was asked for, with `--live`. */
  live: boolean;
  /** Settings from the environment. They come before the file's. */
  env: Settings;
  /** Settings from the file. */
  vars: Settings;
}

/** A Pikku to ask, and the secret to ask it with. */
export interface Target {
  /** Its address, with no path. */
  origin: string;
  secret: string;
}

export type Found = { ok: true; target: Target } | { ok: false; why: string };

/** A setting that is there and is not empty. */
const set = (value: string | undefined): string | undefined =>
  value === undefined || value.trim() === "" ? undefined : value.trim();

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

const isLocal = (hostname: string): boolean =>
  LOCAL_HOSTS.has(hostname) || hostname.endsWith(".localhost");

/** The file the settings for this are read from. */
export const fileFor = (live: boolean): string =>
  live ? LIVE_FILE : LOCAL_FILE;

/** Where to ask, before it has been checked. */
const addressOf = (asked: Asked): string | undefined => {
  const given =
    set(asked.to) ?? set(asked.env.PIKKU_URL) ?? set(asked.vars.PIKKU_URL);

  if (given !== undefined || asked.live) {
    return given;
  }

  const port =
    set(asked.env.WORLD_PORT) ?? set(asked.vars.WORLD_PORT) ?? WORLD_PORT;

  return `http://localhost:${port}`;
};

/**
 * Works out which Pikku to ask. With nothing said it is the one on this
 * machine. A deployed one has to be named, in its file or with `--to`.
 */
export const findTarget = (asked: Asked): Found => {
  const file = fileFor(asked.live);
  const address = addressOf(asked);

  if (address === undefined) {
    return {
      ok: false,
      why: `Say where the deployed Pikku is: set PIKKU_URL in ${file}, or pass --to.`,
    };
  }

  if (!URL.canParse(address)) {
    return { ok: false, why: `${address} is not an address.` };
  }

  const url = new URL(address);

  const safe =
    url.protocol === "https:" ||
    (url.protocol === "http:" && isLocal(url.hostname));

  if (!safe) {
    return {
      ok: false,
      why: `${url.origin} is not asked: the admin secret only goes over https, or to this machine.`,
    };
  }

  const secret = set(asked.env.ADMIN_SECRET) ?? set(asked.vars.ADMIN_SECRET);

  if (secret === undefined) {
    return {
      ok: false,
      why: `There is no admin secret to ask with. Set ADMIN_SECRET in ${file}.`,
    };
  }

  return { ok: true, target: { origin: url.origin, secret } };
};
