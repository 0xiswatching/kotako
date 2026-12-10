import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";

import { act } from "react";

import { Admin } from "../../../src/client/pages/admin.tsx";
import type { AdminPage, XSeen } from "../../../src/world/admin.ts";
import { HOUR, MINUTE } from "../../../src/world/clock.ts";
import type { Reef } from "../admin/reef.ts";
import { NOW, QUIET, SECRET, X_ASKS, hear, islandWith } from "../admin/reef.ts";
import { asked, draw, press, serve, type, withPage } from "../page.ts";

withPage();

const UNREACHED = "The reef could not be reached. Try again in a moment.";

const LOST =
  "The reef could not be reached just now. This is what it last said, and the page will catch up when it answers again.";

/** What the page has asked to have done again and again, in order. */
const rounds: (() => void)[] = [];

/** What the tests stand in for, for the length of each. */
const STOOD_IN = ["setInterval", "clearInterval"] as const;

/** What was under those names before a test, to put back after it. */
const own = new Map<
  (typeof STOOD_IN)[number],
  PropertyDescriptor | undefined
>();

beforeEach(() => {
  for (const name of STOOD_IN) {
    own.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
  }

  // The page asks the reef again every few seconds. A test need not
  // wait: it says itself when the time has come round.
  Object.defineProperty(globalThis, "setInterval", {
    configurable: true,
    value: (again: () => void): number => rounds.push(again),
  });

  Object.defineProperty(globalThis, "clearInterval", {
    configurable: true,
    value: (id: number): void => {
      rounds.splice(id - 1, 1);
    },
  });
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
});

/** A reef with a good deal going on, and a few things gone wrong. */
const BUSY: AdminPage = {
  ...QUIET,
  loop: {
    busy: ["heartbeat", "make"],
    cachedShare: 0.968,
    failed: [
      {
        action: null,
        error: "It timed out.",
        ms: 30_000,
        ok: false,
        realAt: NOW - 90_000,
      },
      {
        action: null,
        error: null,
        ms: 1200,
        ok: false,
        realAt: NOW - 2 * HOUR,
      },
    ],
    failures: 2,
    lastTurn: {
      action: "go_to shallows",
      error: null,
      ms: 5200,
      ok: true,
      realAt: NOW - 12_000,
    },
    nextBeatAt: NOW + 5 * MINUTE,
    pending: { attempts: 2, heartbeat: 418 },
    standIn: false,
    tickedAt: NOW - 3000,
    turns: 417,
  },
  money: {
    budget: 10,
    dayEndsAt: NOW + 4 * HOUR,
    days: [
      {
        dayStart: Date.UTC(2026, 11, 6),
        gifts: 0.02,
        making: 0.3,
        mind: 1.5,
        reading: 0.05,
        sleep: 0.25,
        total: 2.12,
        turns: 96,
      },
      {
        dayStart: Date.UTC(2026, 11, 5),
        gifts: 0,
        making: 0,
        mind: 2.4,
        reading: 0.011,
        sleep: 0.4,
        total: 2.811,
        turns: 143,
      },
    ],
    ever: 31.4,
    spent: false,
    spentToday: 2.12,
  },
  sessions: {
    making: { id: "session-of-the-maker", what: "a paper boat" },
    mind: { day: 11, id: "session-of-the-mind", stale: true },
  },
};

/** A button, found by the words on it. */
const button = (within: HTMLElement, words: string): HTMLButtonElement => {
  const found = [...within.querySelectorAll("button")].find(
    (each) => each.textContent === words
  );

  if (!found) {
    throw new Error(`There is no button that says “${words}”.`);
  }

  return found;
};

/** Whether the page has a button with these words on it. */
const hasButton = (within: HTMLElement, words: string): boolean =>
  [...within.querySelectorAll("button")].some(
    (each) => each.textContent === words
  );

/** A field to type in, found by the words of its label. */
const field = (
  within: HTMLElement,
  words: string
): HTMLInputElement | HTMLTextAreaElement => {
  const label = [...within.querySelectorAll("label")].find(
    (each) => each.textContent === words
  );

  const found = document.querySelector(`[id="${label?.htmlFor}"]`);

  if (
    found instanceof HTMLInputElement ||
    found instanceof HTMLTextAreaElement
  ) {
    return found;
  }

  throw new Error(`There is no field labelled “${words}”.`);
};

/** Whether the page has a field with these words for its label. */
const hasField = (within: HTMLElement, words: string): boolean =>
  [...within.querySelectorAll("label")].some(
    (each) => each.textContent === words
  );

/** What the page says against a name: a figure, or a line of a list. */
const against = (within: HTMLElement, name: string): string | null => {
  const term = [...within.querySelectorAll("dt")].find(
    (each) => each.textContent === name
  );

  return term?.nextElementSibling?.textContent ?? null;
};

/** What the page says against each of several names, in their order. */
const againstEach = (
  within: HTMLElement,
  names: readonly string[]
): (string | null)[] => names.map((name) => against(within, name));

/** A part of the page, found by its heading. */
const part = (within: HTMLElement, title: string): HTMLElement => {
  const heading = [...within.querySelectorAll("h2")].find(
    (each) => each.textContent === title
  );

  const found = heading?.closest("section");

  if (!found) {
    throw new Error(`The page has no part headed “${title}”.`);
  }

  return found;
};

/** What the page tells whoever is using it: every line that is not empty. */
const told = (within: HTMLElement): string[] =>
  [...within.querySelectorAll("output")].flatMap((each) =>
    each.textContent === "" ? [] : [each.textContent]
  );

/** The table of what each day cost, row by row and cell by cell. */
const spending = (within: HTMLElement): string[][] =>
  [...within.querySelectorAll("tr")].map((row) =>
    [...row.querySelectorAll("th, td")].map((cell) => cell.textContent)
  );

/** What the page asks of search engines, if it asks anything. */
const robots = (): string | null =>
  document.head.querySelector('meta[name="robots"]')?.getAttribute("content") ??
  null;

/** Draws the page, asking the reef given, without a secret yet. */
const visit = async (reef: Reef): Promise<HTMLElement> => {
  serve(reef.answer);

  return await draw(<Admin />);
};

/** Types a secret into the page and sends it, and waits for the answer. */
const signIn = async (
  within: HTMLElement,
  reef: Reef,
  secret: string
): Promise<void> => {
  await type(field(within, "Admin secret"), secret);
  await press(button(within, "Open"));
  await hear(reef);
};

/** Draws the page and opens it with the reef's secret. */
const openOn = async (reef: Reef): Promise<HTMLElement> => {
  const within = await visit(reef);
  await signIn(within, reef, SECRET);

  return within;
};

/** Has the time come round for the page to ask the reef again. */
const comeRound = async (reef: Reef): Promise<void> => {
  await act(() => {
    for (const again of rounds) {
      again();
    }
  });

  await hear(reef);
};

/** Asks for something to happen, and waits for the reef's answer. */
const makeHappen = async (
  within: HTMLElement,
  reef: Reef,
  words: string
): Promise<void> => {
  await type(field(within, "What happens on the reef"), words);
  await press(button(within, "Make it happen"));
  await hear(reef);
};

describe("the admin page, before it is opened", () => {
  it("asks for the admin secret, and asks the reef nothing", async () => {
    const within = await visit(islandWith());
    const secret = field(within, "Admin secret");

    expect(within.querySelector("h1")?.textContent).toBe("Admin");
    expect(secret.getAttribute("type")).toBe("password");
    expect(button(within, "Open").disabled).toBeTruthy();
    expect(told(within)).toStrictEqual([]);
    expect(asked).toHaveLength(0);
  });

  it("asks search engines to leave it out, for as long as it is shown", async () => {
    const before = robots();
    const within = await visit(islandWith());
    const shown = robots();
    await draw(null, within);

    expect(before).toBeNull();
    expect(shown).toBe("noindex");
    expect(robots()).toBeNull();
  });

  it("says it is opening while the reef checks the secret", async () => {
    const reef = islandWith();
    const within = await visit(reef);
    await type(field(within, "Admin secret"), SECRET);
    const ready = button(within, "Open").disabled;
    await press(button(within, "Open"));

    expect(ready).toBeFalsy();
    expect(told(within)).toStrictEqual(["Opening…"]);
    expect(hasField(within, "Admin secret")).toBeFalsy();
    expect(asked[0]?.headers.get("Authorization")).toBe(`Bearer ${SECRET}`);
  });

  it("says so when the secret is not the reef's, and asks for it again", async () => {
    const reef = islandWith();
    const within = await visit(reef);
    await signIn(within, reef, "a-guess-that-is-not-the-secret");

    expect(told(within)).toStrictEqual(["That is not the secret."]);
    expect(field(within, "Admin secret").value).toBe("");
  });

  it("says there is no admin page where the reef has no secret set", async () => {
    const reef = islandWith();
    reef.secret = undefined;
    const within = await visit(reef);
    await signIn(within, reef, SECRET);

    expect(told(within)).toStrictEqual([
      "There is no admin page here, because no admin secret is set.",
    ]);
    expect(hasField(within, "Admin secret")).toBeTruthy();
  });

  it("says so when the reef cannot be reached", async () => {
    const reef = islandWith();
    reef.trouble = "away";
    const within = await visit(reef);
    await signIn(within, reef, SECRET);

    expect(told(within)).toStrictEqual([UNREACHED]);
    expect(hasField(within, "Admin secret")).toBeTruthy();
  });

  it("asks for the secret again when it is loaded again", async () => {
    const reef = islandWith();
    const first = await openOn(reef);
    await draw(null, first);
    const again = await visit(reef);

    expect(hasField(again, "Admin secret")).toBeTruthy();
    expect(field(again, "Admin secret").value).toBe("");
    expect(asked).toHaveLength(1);
  });
});

describe("the admin page, once it is open", () => {
  it("says so when the reef stops answering, and keeps what it last said", async () => {
    const reef = islandWith();
    const within = await openOn(reef);
    reef.trouble = "away";
    await comeRound(reef);
    const away = told(within);
    reef.trouble = "none";
    await comeRound(reef);

    expect(away).toStrictEqual([LOST]);
    expect(within.textContent).toContain("Running.");
    expect(told(within)).toStrictEqual([]);
  });

  it("says how Kotako is running, with the reef's time and the day's money", async () => {
    const within = await openOn(islandWith(BUSY));

    expect(within.textContent).toContain("Running.");
    expect(
      againstEach(within, [
        "Reef time",
        "Right now",
        "Spent today",
        "Last tick",
      ])
    ).toStrictEqual([
      "8:00 pm, day 12",
      "Sitting by the water",
      "$2.12 of $10.00",
      "3 s ago",
    ]);
  });

  it("keeps the secret off the page, out of its address and out of the browser's keeping", async () => {
    const within = await openOn(islandWith(BUSY));

    expect(within.innerHTML).not.toContain(SECRET);
    expect(location.href).toBe("http://localhost/");
    expect(sessionStorage).toHaveLength(0);
    expect(localStorage).toHaveLength(0);
    expect(document.cookie).toBe("");
  });

  it("says how the loop is doing", async () => {
    const within = await openOn(islandWith(BUSY));

    expect(
      againstEach(part(within, "The loop"), [
        "Last turn",
        "Next heartbeat",
        "Turns taken",
        "Failures in a row",
        "Turn under way",
        "Under way now",
        "Input from the cache",
        "Watch",
      ])
    ).toStrictEqual([
      "12 s ago, took 5 s: go_to shallows",
      "8:05 pm, reef time",
      "417",
      "2",
      "Turn 418, started 2 times",
      "a turn, making something",
      "97%",
      "All is well. Word is sent if that changes.",
    ]);
  });

  it("lists the latest turns that failed, with why if a reason was given", async () => {
    const within = await openOn(islandWith(BUSY));
    const loop = part(within, "The loop");

    const failed = [...loop.querySelectorAll("li")].map(
      (each) => each.textContent
    );

    expect(loop.querySelector("h3")?.textContent).toBe(
      "Latest turns that failed"
    );
    expect(failed).toStrictEqual([
      "1 min ago: It timed out.",
      "2 h ago: no reason given",
    ]);
  });

  it("says what a loop that has yet to take a turn has done: nothing", async () => {
    const within = await openOn(islandWith());
    const loop = part(within, "The loop");

    expect(
      againstEach(loop, [
        "Last turn",
        "Turn under way",
        "Under way now",
        "Input from the cache",
      ])
    ).toStrictEqual(["None yet", "None", "Nothing", "Not known yet"]);
    expect(loop.querySelector("h3")).toBeNull();
    expect(loop.querySelectorAll("li")).toHaveLength(0);
  });

  it("lays out what each day cost, by what the money went on", async () => {
    const within = await openOn(islandWith(BUSY));
    const money = part(within, "Money");

    expect(money.querySelector("p")?.textContent).toBe(
      "Money is counted by the real day, in UTC. Today ends in 4 h. Everything spent since Kotako was born comes to $31.40."
    );
    expect(spending(money)).toStrictEqual([
      ["Day", "Mind", "Sleep", "Reading", "Gifts", "Making", "Total", "Turns"],
      ["6 Dec", "$1.50", "$0.25", "$0.050", "$0.020", "$0.30", "$2.12", "96"],
      ["5 Dec", "$2.40", "$0.40", "$0.011", "$0", "$0", "$2.81", "143"],
    ]);
  });

  it("says nothing has been spent in place of the table, until something is", async () => {
    const within = await openOn(islandWith());
    const money = part(within, "Money");

    expect(money.textContent).toContain("Nothing has been spent yet.");
    expect(money.textContent).toContain("comes to $0.");
    expect(money.querySelector("table")).toBeNull();
  });

  it("names the sessions that are open, and the model each job runs on", async () => {
    const within = await openOn(islandWith(BUSY));

    expect(
      againstEach(part(within, "Sessions and models"), [
        "Mind's session",
        "Maker's session",
        "Mind",
        "Sleep",
        "Reader",
        "Judge of gifts",
        "Maker",
      ])
    ).toStrictEqual([
      "session-of-the-mind, opened on day 11, not to be used again",
      "session-of-the-maker, making “a paper boat”",
      "a-model-to-think",
      "a-model-to-sleep",
      "a-model-to-read",
      "a-model-to-judge",
      "a-model-to-make",
    ]);
  });

  it("says so when no session is open, or the day one was opened is not known", async () => {
    const none = await openOn(islandWith());
    const closed = againstEach(none, ["Mind's session", "Maker's session"]);
    await draw(null, none);

    const undated = await openOn(
      islandWith({
        ...QUIET,
        sessions: {
          making: null,
          mind: { day: null, id: "session-of-the-mind", stale: false },
        },
      })
    );

    expect(closed).toStrictEqual(["None open", "None open"]);
    expect(against(undated, "Mind's session")).toBe(
      "session-of-the-mind, opened on day ?"
    );
  });
});

describe("pausing Kotako from the admin page", () => {
  it("asks the reef to pause, and then offers to resume", async () => {
    const reef = islandWith();
    const within = await openOn(reef);
    await press(button(within, "Pause Kotako"));
    const waiting = button(within, "Pause Kotako").disabled;
    await hear(reef);

    expect(waiting).toBeTruthy();
    expect(asked.at(-1)?.url).toBe("http://localhost/api/admin/pause");
    expect(within.textContent).toContain(
      "Paused just now. Kotako sleeps until resumed, and nothing that costs money is started."
    );
    expect(against(within, "Watch")).toBe("Not kept while Kotako is paused.");
    expect(button(within, "Resume Kotako").disabled).toBeFalsy();
  });

  it("asks the reef to let Kotako up again, and then offers to pause", async () => {
    const reef = islandWith({
      ...QUIET,
      paused: { since: NOW - 2 * MINUTE },
    });

    const within = await openOn(reef);
    const before = within.textContent;
    await press(button(within, "Resume Kotako"));
    await hear(reef);

    expect(before).toContain("Paused 2 min ago.");
    expect(asked.at(-1)?.url).toBe("http://localhost/api/admin/resume");
    expect(within.textContent).toContain("Running.");
    expect(hasButton(within, "Pause Kotako")).toBeTruthy();
  });

  it("forgets the secret and shuts when it is locked", async () => {
    const reef = islandWith();
    const within = await openOn(reef);
    await press(button(within, "Lock"));
    await hear(reef);

    expect(asked).toHaveLength(1);
    expect(field(within, "Admin secret").value).toBe("");
    expect(told(within)).toStrictEqual([]);
    expect(within.textContent).not.toContain("Running.");
  });
});

/** Stands in for the page leaving for another address, and keeps where to. */
const leaving = () =>
  spyOn(location, "assign").mockImplementation(() => {
    // The page stays where it is.
  });

describe("Kotako's name on X, on the admin page", () => {
  /** Kotako with a name on X and nobody signed in under it. */
  const OUT: XSeen = {
    account: null,
    handle: "kotako_world",
    posts: 0,
    read: 0,
    replies: 0,
    trouble: null,
    waiting: 0,
  };

  const IN: XSeen = {
    ...OUT,
    account: { handle: "kotako_world", since: NOW - 3 * HOUR },
    posts: 2,
    read: 7,
    replies: 1,
    waiting: 1,
  };

  const SIGN_IN = "Sign in to X as @kotako_world";

  it("is not there for a Kotako that says nothing of X", async () => {
    const within = await openOn(islandWith());

    expect(() => part(within, "X")).toThrow("The page has no part headed “X”.");
    expect(part(within, "Sessions and models")).toBeDefined();
  });

  it("says so where X is not set up, and offers no way in", async () => {
    const reef = islandWith({ ...QUIET, x: { ...OUT, handle: null } });
    const x = part(await openOn(reef), "X");

    expect(against(x, "Account")).toBe(
      "Not set up. Kotako has no name there until X_HANDLE and the app’s two keys are set."
    );
    expect(x.querySelectorAll("button")).toHaveLength(0);
    expect(against(x, "Last trouble")).toBeNull();
  });

  it("offers to sign Kotako in, and leaves for X to do it", async () => {
    const left = leaving();
    const reef = islandWith({ ...QUIET, x: OUT });
    const x = part(await openOn(reef), "X");
    await press(button(x, SIGN_IN));
    const waiting = button(x, SIGN_IN).disabled;
    await hear(reef);
    const went = left.mock.calls;
    left.mockRestore();

    expect(against(x, "Account")).toBe(
      "Not signed in. Kotako is to be @kotako_world there."
    );
    expect(waiting).toBeTruthy();
    expect(asked.at(-1)?.url).toBe("http://localhost/api/admin/x/connect");
    expect(went).toStrictEqual([
      [`${X_ASKS}&redirect_uri=http://localhost/api/x/callback`],
    ]);
    expect(button(x, SIGN_IN).disabled).toBeFalsy();
  });

  it("stays where it is when the reef gives it nowhere to go", async () => {
    const left = leaving();
    const reef = islandWith({ ...QUIET, x: OUT });
    const x = part(await openOn(reef), "X");
    reef.trouble = "broken";
    await press(button(x, SIGN_IN));
    await hear(reef);
    const went = left.mock.calls;
    left.mockRestore();

    expect(went).toStrictEqual([]);
    expect(button(x, SIGN_IN).disabled).toBeFalsy();
  });

  it("says who Kotako is signed in as, what the day has held, and the last trouble", async () => {
    const trouble = {
      at: NOW - 20 * MINUTE,
      why: "X answered 402: CreditsDepleted",
    };

    const reef = islandWith({ ...QUIET, x: { ...IN, trouble } });
    const x = part(await openOn(reef), "X");

    expect(againstEach(x, ["Account", "Today", "Last trouble"])).toStrictEqual([
      "Signed in as @kotako_world, 3 h ago.",
      "2 of 24 posts and 1 of 100 answers written. 1 waiting for an answer. 7 read from X.",
      "X answered 402: CreditsDepleted (20 min ago)",
    ]);
    expect(hasButton(x, SIGN_IN)).toBeFalsy();
  });

  it("signs Kotako out when asked, and then offers the way back in", async () => {
    const reef = islandWith({ ...QUIET, x: IN });
    const within = await openOn(reef);
    await press(button(part(within, "X"), "Sign out of X"));
    await hear(reef);

    expect(asked.at(-1)?.url).toBe("http://localhost/api/admin/x/disconnect");
    expect(against(part(within, "X"), "Account")).toBe(
      "Not signed in. Kotako is to be @kotako_world there."
    );
    expect(hasButton(part(within, "X"), SIGN_IN)).toBeTruthy();
  });

  it("says how a sign-in went to whoever X has just sent back, before the page is opened", async () => {
    history.replaceState(null, "", "/admin?x=connected");
    const back = told(await visit(islandWith()));
    history.replaceState(null, "", "/admin?x=%3Cb%3Enonsense");
    const odd = told(await visit(islandWith()));
    history.replaceState(null, "", "/");

    expect(back).toStrictEqual(["Kotako is signed in to X."]);
    expect(odd).toStrictEqual([]);
  });
});

describe("making something happen from the admin page", () => {
  it("waits for a sentence before it can be sent", async () => {
    const within = await openOn(islandWith());
    const sentence = field(within, "What happens on the reef");
    const empty = button(within, "Make it happen").disabled;
    await type(sentence, "   ");
    const blank = button(within, "Make it happen").disabled;
    await type(sentence, "A crate washed up at the Shallows.");

    expect(sentence.maxLength).toBe(200);
    expect(empty).toBeTruthy();
    expect(blank).toBeTruthy();
    expect(button(within, "Make it happen").disabled).toBeFalsy();
  });

  it("sends the sentence to the reef, and says so while it waits", async () => {
    const reef = islandWith();
    const within = await openOn(reef);
    await type(
      field(within, "What happens on the reef"),
      "A crate washed up at the Shallows."
    );
    await press(button(within, "Make it happen"));
    const sent = await asked.at(-1)?.text();

    expect(button(within, "Making it happen…").disabled).toBeTruthy();
    expect(asked.at(-1)?.method).toBe("POST");
    expect(asked.at(-1)?.url).toBe("http://localhost/api/admin/event");
    expect(sent).toBe('{"text":"A crate washed up at the Shallows."}');
  });

  it("says what happened, as the reef worded it, and clears the sentence", async () => {
    const reef = islandWith();
    const within = await openOn(reef);
    await makeHappen(within, reef, "  A crate washed up at the Shallows.  ");

    expect(told(within)).toStrictEqual([
      "It happened: “A crate washed up at the Shallows.”",
    ]);
    expect(field(within, "What happens on the reef").value).toBe("");
    expect(reef.happened).toStrictEqual(["A crate washed up at the Shallows."]);
    expect(hasButton(within, "Make it happen")).toBeTruthy();
  });

  it("says so when the reef finds the sentence unfit, and keeps it to be put right", async () => {
    const reef = islandWith();
    reef.strict = true;
    const within = await openOn(reef);
    await makeHappen(within, reef, "Something the reef will not show.");

    expect(told(within)).toStrictEqual([
      "That is not something that can happen on the reef.",
    ]);
    expect(field(within, "What happens on the reef").value).toBe(
      "Something the reef will not show."
    );
    expect(reef.happened).toStrictEqual([]);
  });

  it("says so when the reef finds nothing in the sentence", async () => {
    const reef = islandWith();
    const within = await openOn(reef);
    await makeHappen(within, reef, "\u0007");

    expect(told(within)).toStrictEqual(["Say what happens first."]);
  });

  it("says so when the reef cannot be reached", async () => {
    const reef = islandWith();
    const within = await openOn(reef);
    reef.trouble = "away";
    await makeHappen(within, reef, "A crate washed up at the Shallows.");

    expect(told(within)).toStrictEqual([UNREACHED]);
    expect(within.textContent).toContain("Running.");
  });
});
