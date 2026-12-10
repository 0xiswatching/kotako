import { act } from "react";

import type { AdminWorld } from "../../../src/server/admin-routes.ts";
import { answerAdmin, isAdminPath } from "../../../src/server/admin-routes.ts";
import { tidyHappening } from "../../../src/server/admin.ts";
import type { AdminPage, HappeningAnswer } from "../../../src/world/admin.ts";
import { HOUR, MINUTE } from "../../../src/world/clock.ts";
import type { Serve } from "../page.ts";
import { settle } from "../page.ts";

/**
 * A pretend reef for the admin page to ask. Its requests are answered by
 * the Worker's own code for them, over a world that is a few lines here: a
 * secret is checked, and a request refused, just as a running Kotako would.
 * No running Kotako is ever asked anything.
 *
 * It answers nothing until a test says so, with `hear`. So what the page
 * shows while it waits can be looked at, and no answer comes at a moment of
 * its own choosing.
 */

/** The secret the pretend reef is run with. It opens nothing real. */
export const SECRET = "a-secret-only-the-tests-know";

/** The real time the reef's page is read: noon on the reef. */
export const NOW = Date.UTC(2026, 11, 6, 20);

/** Where the pretend reef sends whoever asks to sign Kotako in to X. */
export const X_ASKS = "https://x.com/i/oauth2/authorize?state=a-ticket";

/** A reef on which little has happened yet, and nothing is wrong. */
export const QUIET: AdminPage = {
  reef: { at: NOW, clockScale: 1, day: 12, doing: "Sitting by the water" },
  loop: {
    busy: [],
    cachedShare: null,
    failed: [],
    failures: 0,
    lastTurn: null,
    nextBeatAt: NOW + 5 * MINUTE,
    pending: null,
    standIn: false,
    tickedAt: NOW - 3000,
    turns: 0,
  },
  models: {
    judge: "a-model-to-judge",
    maker: "a-model-to-make",
    mind: "a-model-to-think",
    reader: "a-model-to-read",
    sleep: "a-model-to-sleep",
  },
  money: {
    budget: 10,
    dayEndsAt: NOW + 4 * HOUR,
    days: [],
    ever: 0,
    spent: false,
    spentToday: 0,
  },
  now: NOW,
  paused: null,
  sessions: { making: null, mind: null },
  watch: { tells: true, trouble: null },
};

export interface Reef {
  /** The secret it is run with. With none, it has no admin page. */
  secret: string | undefined;
  /** What it shows an admin now. */
  page: AdminPage;
  /** What is wrong with it: it cannot be reached, or it answers badly. */
  trouble: "none" | "away" | "broken";
  /** Whether it finds what it is asked to make happen unfit to show. */
  strict: boolean;
  /** What an admin has made happen on it, oldest first. */
  happened: string[];
  /**
   * Takes one of the admin page's requests, to answer as the Worker does
   * once its answers are let go.
   */
  answer: Serve;
  /** Lets go its answers to everything it has been asked so far. */
  giveAnswers: () => Promise<void>;
}

/** Waits for an answer to be given, whether or not it is a good one. */
const given = async (answering: Promise<Response>): Promise<void> => {
  try {
    await answering;
  } catch {
    // A reef that cannot be reached has given all the answer it will.
  }
};

/** A pretend reef, which shows an admin the page it is given. */
export const islandWith = (page: AdminPage = QUIET): Reef => {
  /** The answers under way, each settled once it has been given. */
  const going: Promise<void>[] = [];
  /** What lets go each answer that is being kept back. */
  const kept: (() => void)[] = [];
  /** What the page asked for that is not the admin's to ask for. */
  const strays: string[] = [];

  const placeEvent = (text: string): HappeningAnswer => {
    const tidied = tidyHappening(text);

    if (!tidied.ok) {
      return tidied;
    }

    if (reef.strict) {
      return { ok: false, why: "unfit" };
    }

    reef.happened.push(tidied.line);

    return { ok: true, text: tidied.line };
  };

  const world: AdminWorld = {
    listGifts: () => Promise.resolve({ gifts: [], total: 0 }),
    lookBackOnX: () => Promise.resolve({ ok: false, why: "off" }),
    pause: () => {
      reef.page = { ...reef.page, paused: { since: reef.page.now } };

      return Promise.resolve(reef.page);
    },
    placeEvent: (text) => Promise.resolve(placeEvent(text)),
    readAdmin: () => Promise.resolve(reef.page),
    removeGift: () => Promise.resolve({ ok: false, why: "unknown" }),
    resume: () => {
      reef.page = { ...reef.page, paused: null };

      return Promise.resolve(reef.page);
    },
    testAlert: () => Promise.resolve({ ok: false, why: "off" }),
    // As a running Kotako does: a sign-in is begun only where X is set up.
    connectX: (origin) =>
      Promise.resolve(
        reef.page.x?.handle
          ? { ok: true, url: `${X_ASKS}&redirect_uri=${origin}/api/x/callback` }
          : { ok: false, why: "off" }
      ),
    disconnectX: () => {
      if (reef.page.x) {
        reef.page = {
          ...reef.page,
          x: { ...reef.page.x, account: null },
        };
      }

      return Promise.resolve(reef.page);
    },
  };

  const respond = async (request: Request): Promise<Response> => {
    const { pathname } = new URL(request.url);

    if (!isAdminPath(pathname)) {
      strays.push(request.url);

      throw new Error(`That is not the admin's to ask for: ${request.url}`);
    }

    // oxlint-disable-next-line promise/avoid-new -- the test lets it go by hand.
    await new Promise<void>((resolve) => {
      kept.push(resolve);
    });

    if (reef.trouble === "away") {
      throw new Error("The reef is away.");
    }

    if (reef.trouble === "broken") {
      return new Response("Something went wrong.", { status: 500 });
    }

    return await answerAdmin(request, pathname, reef.secret, () =>
      Promise.resolve(world)
    );
  };

  const reef: Reef = {
    answer: async (request) => {
      const answering = respond(request);
      going.push(given(answering));

      return await answering;
    },
    giveAnswers: async () => {
      for (const letGo of kept.splice(0)) {
        letGo();
      }

      await Promise.all(going.splice(0));

      // The page takes a request that fails in its stride, so it is said here.
      if (strays.length > 0) {
        throw new Error(`The page asked for ${strays.join(" and ")}.`);
      }
    },
    happened: [],
    page,
    secret: SECRET,
    strict: false,
    trouble: "none",
  };

  return reef;
};

/**
 * Has the reef answer what the page has asked of it, and waits for the
 * page to take the answers in.
 */
export const hear = async (reef: Reef): Promise<void> => {
  await act(async () => {
    await reef.giveAnswers();
    await settle();
  });
};
