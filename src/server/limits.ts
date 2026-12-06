/**
 * How often one address may ask the world for anything. The world is one
 * Durable Object, which answers one thing at a time and gives Pikku's mind
 * its turns in between. Asking without end from one place would crowd out
 * everybody else, and Pikku, so the Worker counts before it asks the object
 * anything, and turns away what is over the count.
 *
 * There are two counts: one of the requests that only read, and a far
 * smaller one of the few that could change something or that try the admin
 * secret. Cloudflare keeps them, where a request arrives, and
 * `wrangler.jsonc` says how many of each there may be in a minute. They are
 * kept quickly and not exactly: a little over may get through, and that is
 * enough.
 */

/** What keeps a count: a Workers rate limiting binding. */
export interface Counter {
  limit: (counted: { key: string }) => Promise<{ success: boolean }>;
}

/** The header Cloudflare puts the address a request came from in. */
const FROM = "CF-Connecting-IP";

/** How many groups an IPv6 address has, and how many of them name a network. */
const GROUPS = 8;
const NETWORK_GROUPS = 4;
const LEADING_ZEROS = /^0+(?=.)/u;

const groupsOf = (part: string): string[] =>
  part === "" ? [] : part.split(":");

/**
 * The network an address is on. For an old address that is the address. For
 * a new one it is the first half: whoever has one such address has every
 * other with the same first half to send from, so they are counted as one.
 */
export const networkOf = (address: string): string => {
  if (!address.includes(":")) {
    return address;
  }

  // Two colons side by side stand for as many groups of nothing as are
  // needed to make the address up to its full length.
  const [front = "", back = ""] = address.toLowerCase().split("::");
  const before = groupsOf(front);
  const after = groupsOf(back);

  const left = Array.from(
    { length: Math.max(GROUPS - before.length - after.length, 0) },
    () => "0"
  );

  return [...before, ...left, ...after]
    .slice(0, NETWORK_GROUPS)
    .map((group) => group.replace(LEADING_ZEROS, ""))
    .join(":");
};

/**
 * The network a request came from, or null where nothing says. Only
 * Cloudflare says: on a developer's own machine nothing does.
 */
export const networkFrom = (request: Request): string | null => {
  const from = request.headers.get(FROM);

  return from === null ? null : networkOf(from);
};

/**
 * Whether a request is one too many from where it came. Where nothing says
 * where that is, nothing is counted.
 */
export const isTooMany = async (
  request: Request,
  counter: Counter
): Promise<boolean> => {
  const from = networkFrom(request);

  if (from === null) {
    return false;
  }

  const { success } = await counter.limit({ key: from });

  return !success;
};

/** How long to wait before asking again, in seconds: one period of a count. */
const WAIT_SECONDS = "60";

/** What is said to a request that is one too many. */
export const tooMany = (): Response =>
  new Response("Too many requests", {
    headers: { "Cache-Control": "no-store", "Retry-After": WAIT_SECONDS },
    status: 429,
  });
