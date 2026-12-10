import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import { act } from "react";

import type { AdminTools, Door } from "../../../src/client/admin/use-admin.ts";
import { useAdmin } from "../../../src/client/admin/use-admin.ts";
import type { AdminPage, HappeningAnswer } from "../../../src/world/admin.ts";
import { asked, draw, serve, withPage } from "../page.ts";
import type { Reef } from "./reef.ts";
import { NOW, QUIET, SECRET, X_ASKS, hear, islandWith } from "./reef.ts";

withPage();

const LOCKED: Door = { status: "locked", why: "none" };

/** What the hook gave each time the page was drawn, latest last. */
const seen: AdminTools[] = [];

/** A page with nothing on it, which keeps what an admin has to work with. */
const Watcher = (): null => {
  seen.push(useAdmin());

  return null;
};

/** What an admin has to work with now. */
const tools = (): AdminTools => {
  const latest = seen.at(-1);

  if (!latest) {
    throw new Error("No page has been drawn yet.");
  }

  return latest;
};

/** How far the page has got. */
const door = (): Door => tools().door;

/** What the reef last told the page, if the page is open. */
const shown = (): AdminPage | null => {
  const now = door();

  return now.status === "open" ? now.page : null;
};

/** Something the page has asked to have done again and again. */
interface Round {
  again: () => void;
  every: number;
  stopped: boolean;
}

/** Everything the page has asked to have done again and again, in order. */
const rounds: Round[] = [];

/** What the tests stand in for, for the length of each. */
const STOOD_IN = ["setInterval", "clearInterval"] as const;

/** What was under those names before a test, to put back after it. */
const own = new Map<
  (typeof STOOD_IN)[number],
  PropertyDescriptor | undefined
>();

/**
 * Stands in for the browser's way of doing something again and again, so
 * that a test need not wait: it says itself when the time has come round.
 */
const standInForRounds = (): void => {
  Object.defineProperty(globalThis, "setInterval", {
    configurable: true,
    value: (again: () => void, every: number): number => {
      rounds.push({ again, every, stopped: false });

      return rounds.length;
    },
  });

  Object.defineProperty(globalThis, "clearInterval", {
    configurable: true,
    value: (id: number): void => {
      const round = rounds[id - 1];

      if (round) {
        round.stopped = true;
      }
    },
  });
};

/** Draws a page that asks the reef given, and gives what it is drawn in. */
const begin = async (reef: Reef): Promise<HTMLElement> => {
  serve(reef.answer);

  return await draw(<Watcher />);
};

/** Tries a secret, without waiting for the reef to answer. */
const tryIt = async (secret: string): Promise<void> => {
  await act(() => {
    tools().open(secret);
  });
};

/** Tries a secret, and waits for the reef's answer. */
const open = async (reef: Reef, secret: string): Promise<void> => {
  await tryIt(secret);
  await hear(reef);
};

/** Has the time come round for everything the page is still doing again. */
const comeRound = async (reef: Reef): Promise<void> => {
  await act(() => {
    for (const round of rounds) {
      if (!round.stopped) {
        round.again();
      }
    }
  });

  await hear(reef);
};

/** Pauses or resumes Kotako, and waits for the reef's answer. */
const change = async (reef: Reef, how: "pause" | "resume"): Promise<void> => {
  const changing = tools()[how]();
  await hear(reef);
  await changing;
};

/** Asks for something to happen, and gives the reef's answer. */
const happen = async (
  reef: Reef,
  text: string
): Promise<HappeningAnswer | null> => {
  const answering = tools().happen(text);
  await hear(reef);

  return await answering;
};

/** A reef on which Kotako has a name on X, and is signed in under it or not. */
const onX = (signedIn: boolean): AdminPage => ({
  ...QUIET,
  x: {
    account: signedIn ? { handle: "kotako_world", since: NOW - 60_000 } : null,
    handle: "kotako_world",
    posts: 0,
    read: 0,
    replies: 0,
    trouble: null,
    waiting: 0,
  },
});

/** Asks to begin a sign-in to X, and gives the address the reef answers with. */
const connect = async (reef: Reef): Promise<string | null> => {
  const answering = tools().connectX();
  await hear(reef);

  return await answering;
};

beforeEach(() => {
  for (const name of STOOD_IN) {
    own.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
  }

  standInForRounds();
});

afterEach(() => {
  for (const [name, was] of own) {
    if (was) {
      Object.defineProperty(globalThis, name, was);
    } else {
      Reflect.deleteProperty(globalThis, name);
    }
  }

  rounds.length = 0;
  seen.length = 0;
});

describe("the door of the admin page", () => {
  it("is locked, and asks the reef nothing, until a secret is given", async () => {
    await begin(islandWith());

    expect(door()).toStrictEqual(LOCKED);
    expect(asked).toHaveLength(0);
    expect(rounds).toHaveLength(0);
  });

  it("opens with the secret, on what the reef says of itself", async () => {
    const reef = islandWith();
    await begin(reef);
    await tryIt(SECRET);
    const waiting = door();
    await hear(reef);

    expect(waiting).toStrictEqual({ status: "opening" });
    expect(door()).toStrictEqual({ lost: false, page: QUIET, status: "open" });
  });

  it("stays locked on a secret that is not the reef's, and forgets it", async () => {
    const reef = islandWith();
    await begin(reef);
    await open(reef, "a-guess-that-is-not-the-secret");
    await tools().pause();

    expect(door()).toStrictEqual({ status: "locked", why: "wrong" });
    expect(rounds.every((round) => round.stopped)).toBeTruthy();
    expect(asked).toHaveLength(1);
  });

  it("says there is no admin page on a reef that has no secret set", async () => {
    const reef = islandWith();
    reef.secret = undefined;
    await begin(reef);
    await open(reef, SECRET);

    expect(door()).toStrictEqual({ status: "locked", why: "off" });
    expect(rounds.every((round) => round.stopped)).toBeTruthy();
  });

  it("says the reef could not be reached, and opens once it can be", async () => {
    const reef = islandWith();
    reef.trouble = "away";
    await begin(reef);
    await open(reef, SECRET);
    const away = door();
    reef.trouble = "none";
    await comeRound(reef);

    expect(away).toStrictEqual({ status: "locked", why: "failed" });
    expect(door()).toStrictEqual({ lost: false, page: QUIET, status: "open" });
  });

  it("takes an answer it can make nothing of as the reef being away", async () => {
    const reef = islandWith();
    reef.trouble = "broken";
    await begin(reef);
    await open(reef, SECRET);

    expect(door()).toStrictEqual({ status: "locked", why: "failed" });
    expect(rounds.map((round) => round.stopped)).toStrictEqual([false]);
  });

  it("locks again when asked to, and stops asking the reef", async () => {
    const reef = islandWith();
    await begin(reef);
    await open(reef, SECRET);
    await act(() => {
      tools().lock();
    });
    await comeRound(reef);

    expect(door()).toStrictEqual(LOCKED);
    expect(rounds.map((round) => round.stopped)).toStrictEqual([true]);
    expect(asked).toHaveLength(1);
  });

  it("asks the reef again at once when the same secret is tried a second time", async () => {
    const reef = islandWith();
    reef.trouble = "away";
    await begin(reef);
    await open(reef, SECRET);
    const away = door();
    reef.trouble = "none";
    await open(reef, SECRET);

    expect(away).toStrictEqual({ status: "locked", why: "failed" });
    expect(asked).toHaveLength(2);
    expect(door()).toStrictEqual({ lost: false, page: QUIET, status: "open" });
    expect(rounds.map((round) => round.stopped)).toStrictEqual([true, false]);
  });

  it("stays locked when the answer to a pause comes after it is locked", async () => {
    const reef = islandWith();
    await begin(reef);
    await open(reef, SECRET);
    const pausing = tools().pause();
    await act(() => {
      tools().lock();
    });
    await hear(reef);
    await pausing;

    expect(reef.page.paused).toStrictEqual({ since: NOW });
    expect(door()).toStrictEqual(LOCKED);
    expect(asked).toHaveLength(2);
  });

  it("takes no notice of an answer that comes after it is locked", async () => {
    const reef = islandWith();
    await begin(reef);
    await tryIt(SECRET);
    await act(() => {
      tools().lock();
    });
    await hear(reef);

    expect(asked).toHaveLength(1);
    expect(door()).toStrictEqual(LOCKED);
  });
});

describe("the secret an admin gives", () => {
  it("is written down nowhere: not in the tab, the browser or a cookie", async () => {
    const reef = islandWith();
    await begin(reef);
    await open(reef, SECRET);

    expect(door().status).toBe("open");
    expect(sessionStorage).toHaveLength(0);
    expect(localStorage).toHaveLength(0);
    expect(document.cookie).toBe("");
  });

  it("is asked for again by a page that is loaded again", async () => {
    const reef = islandWith();
    const within = await begin(reef);
    await open(reef, SECRET);
    await draw(null, within);
    await draw(<Watcher />);

    expect(door()).toStrictEqual(LOCKED);
    expect(asked).toHaveLength(1);
  });

  it("goes to the reef's own admin addresses as a bearer token, and nowhere else", async () => {
    const reef = islandWith();
    await begin(reef);
    await open(reef, SECRET);
    await change(reef, "pause");
    await change(reef, "resume");
    await happen(reef, "A boat went past, a long way out.");
    const sent = await Promise.all(asked.map((request) => request.text()));

    expect(
      asked.map((request) => `${request.method} ${request.url}`)
    ).toStrictEqual([
      "GET http://localhost/api/admin",
      "POST http://localhost/api/admin/pause",
      "POST http://localhost/api/admin/resume",
      "POST http://localhost/api/admin/event",
    ]);
    expect(
      asked.map((request) => request.headers.get("Authorization"))
    ).toStrictEqual(asked.map(() => `Bearer ${SECRET}`));
    expect(sent).toStrictEqual([
      "",
      "",
      "",
      '{"text":"A boat went past, a long way out."}',
    ]);
  });
});

describe("what the admin page knows of the reef", () => {
  it("is asked for again every ten seconds", async () => {
    const reef = islandWith();
    await begin(reef);
    await open(reef, SECRET);
    reef.page = { ...QUIET, now: NOW + 10_000 };
    await comeRound(reef);

    expect(rounds.map((round) => round.every)).toStrictEqual([10_000]);
    expect(asked).toHaveLength(2);
    expect(shown()?.now).toBe(NOW + 10_000);
  });

  it("stays as it was last heard while the reef cannot be reached, and says so", async () => {
    const reef = islandWith();
    await begin(reef);
    await open(reef, SECRET);
    reef.trouble = "away";
    await comeRound(reef);
    const away = door();
    reef.trouble = "none";
    await comeRound(reef);

    expect(asked).toHaveLength(3);
    expect(away).toStrictEqual({ lost: true, page: QUIET, status: "open" });
    expect(door()).toStrictEqual({ lost: false, page: QUIET, status: "open" });
  });

  it("is no longer asked for once the page is closed", async () => {
    const reef = islandWith();
    const within = await begin(reef);
    await open(reef, SECRET);
    await draw(null, within);

    expect(rounds.map((round) => round.stopped)).toStrictEqual([true]);
  });
});

describe("what an admin can do from the page", () => {
  it("pauses Kotako and lets Kotako up, showing the reef as it is after each", async () => {
    const reef = islandWith();
    await begin(reef);
    await open(reef, SECRET);
    await change(reef, "pause");
    const paused = shown()?.paused;
    await change(reef, "resume");

    expect(paused).toStrictEqual({ since: NOW });
    expect(shown()?.paused).toBeNull();
    expect(reef.page.paused).toBeNull();
  });

  it("leaves the page as it was when the reef does not make the change", async () => {
    const reef = islandWith();
    await begin(reef);
    await open(reef, SECRET);
    reef.trouble = "broken";
    await change(reef, "pause");

    expect(asked).toHaveLength(2);
    expect(door()).toStrictEqual({ lost: false, page: QUIET, status: "open" });
  });

  it("makes something happen on the reef, as the reef words it", async () => {
    const reef = islandWith();
    await begin(reef);
    await open(reef, SECRET);

    const answer = await happen(reef, "  A crate washed up at the Shallows.  ");

    expect(answer).toStrictEqual({
      ok: true,
      text: "A crate washed up at the Shallows.",
    });
    expect(reef.happened).toStrictEqual(["A crate washed up at the Shallows."]);
  });

  it("passes on why the reef would not let something happen", async () => {
    const reef = islandWith();
    await begin(reef);
    await open(reef, SECRET);
    const nothing = await happen(reef, "\u0007");
    reef.strict = true;
    const unfit = await happen(reef, "Something the reef will not show.");

    expect(nothing).toStrictEqual({ ok: false, why: "empty" });
    expect(unfit).toStrictEqual({ ok: false, why: "unfit" });
    expect(reef.happened).toStrictEqual([]);
  });

  it("has no answer when the reef is away, or answers something else", async () => {
    const reef = islandWith();
    await begin(reef);
    await open(reef, SECRET);
    reef.trouble = "away";
    const away = await happen(reef, "A boat went past.");
    reef.trouble = "broken";
    const broken = await happen(reef, "A boat went past.");

    expect(away).toBeNull();
    expect(broken).toBeNull();
    expect(asked).toHaveLength(3);
  });

  it("asks the reef for nothing while the door is locked", async () => {
    const reef = islandWith();
    await begin(reef);
    await change(reef, "pause");
    await change(reef, "resume");
    const answer = await happen(reef, "A boat went past.");

    expect(answer).toBeNull();
    expect(asked).toHaveLength(0);
    expect(door()).toStrictEqual(LOCKED);
  });
});

describe("Kotako's name on X, from the admin page", () => {
  it("begins a sign-in, and gives the address at X to go to", async () => {
    const reef = islandWith(onX(false));
    await begin(reef);
    await open(reef, SECRET);
    const address = await connect(reef);
    const last = asked.at(-1);

    expect(address).toBe(
      `${X_ASKS}&redirect_uri=http://localhost/api/x/callback`
    );
    expect(last?.method).toBe("POST");
    expect(last?.url).toBe("http://localhost/api/admin/x/connect");
    expect(last?.headers.get("Authorization")).toBe(`Bearer ${SECRET}`);
  });

  it("has no address to give where X is not set up, or the reef is away", async () => {
    const reef = islandWith();
    await begin(reef);
    await open(reef, SECRET);
    const off = await connect(reef);
    reef.trouble = "away";
    const away = await connect(reef);

    expect(off).toBeNull();
    expect(away).toBeNull();
    expect(asked).toHaveLength(3);
  });

  it("signs Kotako out, and shows the reef as it then is", async () => {
    const reef = islandWith(onX(true));
    await begin(reef);
    await open(reef, SECRET);
    const before = shown()?.x?.account;
    const leaving = tools().disconnectX();
    await hear(reef);
    await leaving;

    expect(before?.handle).toBe("kotako_world");
    expect(asked.at(-1)?.url).toBe("http://localhost/api/admin/x/disconnect");
    expect(shown()?.x?.account).toBeNull();
  });

  it("asks the reef for nothing while the door is locked", async () => {
    const reef = islandWith(onX(true));
    await begin(reef);
    const address = await connect(reef);
    await tools().disconnectX();

    expect(address).toBeNull();
    expect(asked).toHaveLength(0);
    expect(reef.page.x?.account).not.toBeNull();
  });
});
