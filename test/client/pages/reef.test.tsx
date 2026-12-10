import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  spyOn,
} from "bun:test";

import { act } from "react";

import { PANEL_COVERS } from "../../../src/client/hud/use-beside.ts";
import type {
  Reef as IslandPage,
  lineInWater as LineInWater,
} from "../../../src/client/pages/reef.tsx";
import { PANELS, hrefFor } from "../../../src/client/routes.ts";
import type { PanelId } from "../../../src/client/routes.ts";
import { SITE } from "../../../src/client/shell.tsx";
import { MINUTE, formatClock } from "../../../src/world/clock.ts";
import { advanceCreature } from "../../../src/world/creature.ts";
import {
  describeDoing,
  describeWaking,
  describeWeather,
} from "../../../src/world/describe.ts";
import { walkDuration } from "../../../src/world/landmarks.ts";
import { findRoute } from "../../../src/world/map.ts";
import type { CoinOnReef, ViewerState } from "../../../src/world/viewer.ts";
import { weatherAt } from "../../../src/world/weather.ts";
import { closeLine, openLine, sendMessage, sent } from "../agent-stand-in.ts";
import { asked, draw, key, press, serve, settle, withPage } from "../page.ts";
import { pressWith, withPress } from "../postcard/press.ts";
import { handed } from "../scene-stand-in.tsx";
import type { Handed } from "../scene-stand-in.tsx";
import { find, seek, wordsOf } from "./find.ts";
import { MORNING, doing, found, worldAt } from "./world.ts";

/** A little longer than a thought takes to fade once it is no longer up. */
const FADED = 340;

const LOOKING = "Looking for Kotako…";
const LOST = "Lost touch with the reef. Trying again.";
const TROUBLE = "This page could not be shown just now. Try again.";

/** The ways to things on the page, as a visitor would pick them out. */
const MENU = 'nav[aria-label="More about Kotako"]';
const SWITCH = 'button[aria-label="Only the reef"]';
const ACCOUNT = 'a[aria-label="Kotako on X, in a new tab"]';
const NOTE = '[aria-labelledby="welcome-title"]';
const PAGE = "dialog";

/** What each page beside the reef is called at its head. */
const NAMES: Readonly<Record<PanelId, string>> = {
  brain: "Who Kotako is",
  diary: "Diary",
  gallery: "Gallery",
  gifts: "Gifts",
  memories: "Memories",
  treasure: "Treasure",
};

/**
 * The name on the tab for each page that asks the reef for what it shows,
 * and which page it is. The one on the treasure is there only on a reef
 * with a coin, and asks for nothing.
 */
const WAYS = PANELS.filter(({ id }) => id !== "treasure").map(
  ({ id, label }) => [label, id] as const
);

/** A reef that has read its coin: one holder, and a little in the treasury. */
const COIN: CoinOnReef = {
  holders: [{ id: "BenBenBe", share: 0.05 }],
  mint: "TheCoinOfTheTestsTheCoinOfTheTests1111111111",
  shell: null,
  treasury: { coins: 1250, sol: 2.5 },
  treasuryAddress: "TheTreasuryOfTheTestsTheTreasuryOfTheTests11",
  whaleAt: null,
};

/** The reef's page, which is loaded once the stand-ins are there. */
let Reef: typeof IslandPage;
let lineInWater: typeof LineInWater;

/** The world most of the tests show: Kotako pottering about at home. */
const world = worldAt(MORNING);

/** The same with Kotako asleep, and twenty minutes of the sleep to go. */
const asleep = doing(world, {
  endsAt: MORNING + 20 * MINUTE,
  kind: "sleeping",
  placeId: "den",
  startedAt: MORNING - 10 * MINUTE,
});

/** No page beside the reef can be had: each says so in place of itself. */
const outOfReach = (): Response => new Response(null, { status: 503 });

/** The part of the reef's API a request was for. */
const pathOf = (request: Request): string => new URL(request.url).pathname;

/** What the scene was handed last. */
const scene = (): Handed => {
  const last = handed.at(-1);

  if (last === undefined) {
    throw new Error("The scene has not been drawn.");
  }

  return last;
};

/** The words in each puff of ink the scene was last handed to hold over Kotako. */
const bubblesOver = async (): Promise<string[]> => {
  const over = await draw(scene().overhead);

  return [...over.querySelectorAll("blockquote")].map(wordsOf);
};

/** Opens the reef at the address of a panel, or at its own. */
const open = async (opened: PanelId | null = null): Promise<void> => {
  history.replaceState(null, "", hrefFor(opened));
  await draw(<Reef opened={opened} />);
};

/** Opens the reef, and has it found: the world and its clock arrive. */
const visit = async (
  state: ViewerState,
  opened: PanelId | null = null
): Promise<void> => {
  await open(opened);
  await found(state);
};

/** Has the visitor be one who came before, and put the note away then. */
const beenBefore = async (): Promise<void> => {
  const on = await draw(<Reef opened={null} />);
  await found(world);
  await press(find("button", "Start watching"));
  await draw(null, on);
  handed.length = 0;
};

/** Presses the tab of a page, by its name. */
const pressWay = async (label: string): Promise<void> => {
  await press(find(`${MENU} a[aria-label="${label}"]`));
};

/** Goes a page back or forward, as the browser's own buttons do. */
const go = async (way: "back" | "forward"): Promise<void> => {
  await act(() => {
    history[way]();
  });
};

/** A screen too narrow for anything to be beside the reef: a phone's. */
const phone = (): EventTarget =>
  Object.assign(new EventTarget(), { matches: false });

/** What the window answers about its width with, to put back after a test. */
let wide: PropertyDescriptor | undefined;

const narrow = (): void => {
  wide = Object.getOwnPropertyDescriptor(globalThis, "matchMedia");
  Object.defineProperty(globalThis, "matchMedia", {
    configurable: true,
    value: phone,
  });
};

/** Keeps what React says of a page that could not be drawn off the screen. */
const hush = () => spyOn(console, "error").mockReturnValue(undefined);

let hushed: ReturnType<typeof hush> | undefined;

/** The key on Kotako's card that makes a postcard of the line in the water. */
const CARD_KEY = 'button[aria-label="Make a postcard of this line"]';

/** The sheet a postcard opens on, by its name. */
const CARD = 'dialog[aria-labelledby="postcard-title"]';

withPage();

withPress();

beforeAll(async () => {
  ({ Reef, lineInWater } = await import("../../../src/client/pages/reef.tsx"));
});

beforeEach(() => {
  serve(outOfReach);
});

afterEach(() => {
  handed.length = 0;
  localStorage.clear();
  history.replaceState(null, "", "/");
  document.title = "";
  hushed?.mockRestore();
  hushed = undefined;

  if (wide) {
    Object.defineProperty(globalThis, "matchMedia", wide);
    wide = undefined;
  }
});

describe("the reef before Kotako is found", () => {
  it("says it is looking for Kotako until the world and its clock arrive", async () => {
    await open();
    const looking = seek("output", LOOKING);
    const drawn = handed.length;
    await found(world);

    expect(wordsOf(find("h1"))).toBe(SITE);
    expect(looking).not.toBeNull();
    expect(drawn).toBe(0);
    expect(seek("output", LOOKING)).toBeNull();
    expect(scene().state).toBe(world);
  });

  it("has the ways to the pages already, with nothing known to be on the doorstep", async () => {
    await open();

    expect(find(`${MENU} a[aria-label="Gifts"]`).getAttribute("href")).toBe(
      "/gifts"
    );
    expect(document.title).toBe(SITE);
  });
});

describe("the reef with Kotako on it", () => {
  beforeEach(beenBefore);

  it("hands the scene the world, the reef's clock and the place Kotako is at", async () => {
    await visit(world);
    const { activePlace, covered, getNow, overhead, state, whole } = scene();
    const now = getNow();

    expect(state).toBe(world);
    expect(activePlace).toBe("den");
    expect(now - MORNING).toBeLessThan(MINUTE);
    expect([covered, overhead, whole]).toStrictEqual([0, null, true]);
  });

  it("picks out the place a walk is headed for", async () => {
    const route = findRoute("den", "shallows");

    const walking = doing(world, {
      endsAt: MORNING + walkDuration({ route }),
      kind: "walking",
      placeId: "den",
      route,
      startedAt: MORNING,
    });

    await visit(walking);

    expect(scene().activePlace).toBe("shallows");
    expect(seek("p", describeDoing(walking.creature.activity))).not.toBeNull();
  });

  it("has the time and the sea on the clock, and what Kotako is doing on its card", async () => {
    const weather = describeWeather(weatherAt(MORNING, world.seed));
    await visit(world);

    expect(
      seek(
        "p > span",
        `The time on the reef is ${formatClock(MORNING)}. The sea is ${weather.toLowerCase()}.`
      )
    ).not.toBeNull();
    expect(wordsOf(find('section[aria-label="How Kotako is"]'))).toStartWith(
      `Kotako${describeDoing(world.creature.activity)}`
    );
    expect(
      find('button[aria-label="Sound"]').getAttribute("aria-pressed")
    ).toBe("false");
  });

  it("says that the sound is off until that has been answered, and then no more", async () => {
    await visit(world);
    const asking = wordsOf(find('section[aria-label="Sound"] p'));
    await press(find('button[aria-label="Leave sound off"]'));

    expect(asking).toBe("Sound is off");
    expect(seek('section[aria-label="Sound"]')).toBeNull();
  });

  it("has a bar for each need and each feeling on the card", async () => {
    await visit(world);

    expect(
      document.querySelectorAll('ul[aria-label="Needs"] meter')
    ).toHaveLength(5);
    expect(
      [...document.querySelectorAll('ul[aria-label="Feelings"] meter')].map(
        (ring) => ring.getAttribute("aria-label")
      )
    ).toStrictEqual(["Mood", "Energy"]);
  });

  it("has the scene hold up what Kotako is thinking, and under it what Kotako said", async () => {
    await visit({
      ...world,
      said: { at: MORNING, text: "A test word." },
      thought: "A test thought.",
    });

    expect(await bubblesOver()).toStrictEqual([
      "A test thought.",
      "“A test word.”",
    ]);
  });

  it("holds up what Kotako said on a turn with no thought", async () => {
    await visit({ ...world, said: { at: MORNING, text: "A test word." } });

    expect(await bubblesOver()).toStrictEqual(["“A test word.”"]);
  });

  it("takes a thought down once Kotako has finished what it was about", async () => {
    const finished = doing(
      { ...world, thought: "A test thought." },
      {
        endsAt: MORNING - MINUTE,
        kind: "eat",
        placeId: "clams",
        startedAt: MORNING - 10 * MINUTE,
      }
    );

    const since = advanceCreature(finished.creature, MORNING, finished.seed);
    await visit(finished);
    const fading = scene().overhead;
    await settle(FADED);

    expect(fading).not.toBeNull();
    expect(scene().overhead).toBeNull();
    expect(seek("p", describeDoing(since.creature.activity))).not.toBeNull();
  });

  it("has no key for a postcard on the card while Kotako has nothing in the water", async () => {
    await visit(world);

    expect(seek(CARD_KEY)).toBeNull();
  });

  it("makes a postcard of what Kotako wrote, from a key on its card, with the day of its life", async () => {
    await visit({
      ...world,
      said: { at: MORNING, text: "A test word." },
      thought: "A test thought.",
    });

    pressWith();
    await press(find(CARD_KEY));
    await settle();

    expect(wordsOf(find(`${CARD} h2`))).toBe("A postcard from the reef");
    expect(find(`${CARD} img`).getAttribute("alt")).toBe(
      "A postcard of what Kotako wrote in ink on day 1: “A test word.”"
    );
  });

  it("makes one of what Kotako is thinking when it has written nothing, and puts it away again", async () => {
    await visit({ ...world, thought: "A test thought." });
    pressWith();
    await press(find(CARD_KEY));
    await settle();

    expect(find(`${CARD} img`).getAttribute("alt")).toBe(
      "A postcard of what Kotako thought on day 1: A test thought."
    );

    await press(find(`${CARD} button`, "Close"));

    expect(seek(CARD)).toBeNull();
  });

  it("says so when touch with the reef is lost, and no longer once it is back", async () => {
    await visit(world);
    const inTouch = seek("output", LOST);
    await closeLine();
    const lost = seek("output", LOST);
    await openLine();

    expect(inTouch).toBeNull();
    expect(lost).not.toBeNull();
    expect(seek("output", LOST)).toBeNull();
  });

  it("prints how many gifts are on the doorstep on the way to the gifts", async () => {
    await visit({
      ...world,
      gifts: [
        { id: "a", kind: "note", place: "den", state: "waiting" },
        { id: "b", kind: "picture", place: "den", state: "waiting" },
        { id: "c", kind: "note", place: "den", state: "kept" },
      ],
    });

    expect(
      seek(`${MENU} a[aria-label="Gifts, 2 on the doorstep"]`)
    ).not.toBeNull();
  });

  it("has no count on the way to the gifts for a world from before there were any", async () => {
    const { gifts: _gifts, ...before } = world;
    await visit(before);

    expect(seek(`${MENU} a[aria-label="Gifts"]`)).not.toBeNull();
  });
});

describe("the line a postcard is made of, on the reef", () => {
  const up = { id: "1", open: true, text: "Up." };
  const fading = { id: "2", open: false, text: "Fading." };

  it("is what Kotako wrote while that is up, whatever it is thinking", () => {
    expect(lineInWater(up, { ...up, text: "A thought." }, 4)).toStrictEqual({
      day: 4,
      text: "Up.",
      written: true,
    });
  });

  it("is what Kotako is thinking when nothing written is up", () => {
    expect(lineInWater(null, up, 4)).toStrictEqual({
      day: 4,
      text: "Up.",
      written: false,
    });
    expect(lineInWater(fading, up, 4)?.written).toBeFalsy();
  });

  it("is nothing when neither is up, or both are fading", () => {
    expect(lineInWater(null, null, 4)).toBeNull();
    expect(lineInWater(fading, fading, 4)).toBeNull();
  });
});

describe("the note for a first visit", () => {
  it("is shown to someone who has not been before, with the key that puts it all away still in its corner", async () => {
    await visit(world);

    expect(wordsOf(find(`${NOTE} h2`))).toBe("Meet Kotako");
    expect(seek(SWITCH)).not.toBeNull();
  });

  it("is put away by Start watching, and that key stays where it was", async () => {
    await visit(world);
    await press(find("button", "Start watching"));

    expect(seek(NOTE)).toBeNull();
    expect(seek(SWITCH)).not.toBeNull();
  });

  it("is not shown again to someone who put it away", async () => {
    await beenBefore();
    await visit(world);

    expect(seek(NOTE)).toBeNull();
    expect(seek(SWITCH)).not.toBeNull();
  });

  it("waits while a page beside the reef is open", async () => {
    await visit(world, "diary");
    const meanwhile = seek(NOTE);
    const corner = seek(SWITCH);
    await press(find(`${PAGE} button[aria-label="Close"]`));

    expect(meanwhile).toBeNull();
    expect(corner).not.toBeNull();
    expect(seek(NOTE)).not.toBeNull();
  });

  it("is not shown on a narrow screen, where it would cover Kotako", async () => {
    narrow();
    await visit(world);
    await press(find(SWITCH));

    expect(seek(MENU)).not.toBeNull();
    expect(seek(NOTE)).toBeNull();
  });
});

describe("a page beside the reef", () => {
  beforeEach(beenBefore);

  it("opens over the reef from its button, at its own address", async () => {
    await visit(world);
    const before = history.length;
    await pressWay("Diary");

    expect(wordsOf(find(`${PAGE} h2`))).toBe("Diary");
    expect(location.pathname).toBe("/diary");
    expect(history.length).toBe(before + 1);
    expect(document.title).toBe(`Diary · ${SITE}`);
    expect(
      find(`${MENU} a[aria-label="Diary"]`).getAttribute("aria-current")
    ).toBe("page");
  });

  it.each(WAYS)(
    "is the one its button says, %s, asked of the reef and named on the tab",
    async (label, id) => {
      await visit(world);
      await pressWay(label);

      expect(wordsOf(find(`${PAGE} h2`))).toBe(NAMES[id]);
      expect(document.title).toBe(`${NAMES[id]} · ${SITE}`);
      expect(location.pathname).toBe(hrefFor(id));
      expect(asked.map(pathOf)).toStrictEqual([`/api/${id}`]);
    }
  );

  it("has no way to the treasure on a reef with no coin", async () => {
    await visit(world);

    expect(seek(`${MENU} a[aria-label="Treasure"]`)).toBeNull();
  });

  it("is the treasure on a reef with a coin, shown from what the reef already has", async () => {
    await visit({ ...world, coin: COIN });
    await pressWay("Treasure");

    expect(wordsOf(find(`${PAGE} h2`))).toBe("Treasure");
    expect(location.pathname).toBe("/treasure");
    expect(wordsOf(find(`${PAGE} code`))).toBe(COIN.mint);
    expect(asked).toStrictEqual([]);
  });

  it("gives way to the next one opened", async () => {
    await visit(world, "diary");
    await pressWay("Memories");

    expect(document.querySelectorAll(PAGE)).toHaveLength(1);
    expect(wordsOf(find(`${PAGE} h2`))).toBe("Memories");
    expect(location.pathname).toBe("/memories");
  });

  it("is open from the start when the address asked for it, and adds nothing to the way back", async () => {
    history.replaceState(null, "", "/memories");
    const before = history.length;
    await visit(world, "memories");

    expect(wordsOf(find(`${PAGE} h2`))).toBe("Memories");
    expect(document.title).toBe(`Memories · ${SITE}`);
    expect(history.length).toBe(before);
    expect(asked.map(pathOf)).toStrictEqual(["/api/memories"]);
  });

  it("has Kotako's portrait stamped beside the name of the one on who Kotako is, and of no other", async () => {
    await visit(world, "brain");
    const stamp = find(`${PAGE} header img`).getAttribute("src");
    await pressWay("Diary");

    expect(stamp).toContain("kotako-portrait");
    expect(seek(`${PAGE} header img`)).toBeNull();
  });

  it("has the picture moved over, to keep Kotako out from behind it", async () => {
    await visit(world);
    const alone = scene().covered;
    await pressWay("Gallery");
    const beside = scene().covered;
    await press(find(`${PAGE} button[aria-label="Close"]`));

    expect(alone).toBe(0);
    expect(beside).toBe(PANEL_COVERS);
    expect(scene().covered).toBe(0);
  });

  it("covers the reef on a narrow screen, so the picture stays where it is", async () => {
    narrow();
    await visit(world, "gallery");

    expect(seek(PAGE)).not.toBeNull();
    expect(scene().covered).toBe(0);
  });

  it("is shut by its own button, which goes back to the reef's address", async () => {
    await visit(world, "gifts");
    await press(find(`${PAGE} button[aria-label="Close"]`));

    expect(seek(PAGE)).toBeNull();
    expect(location.pathname).toBe("/");
    expect(document.title).toBe(SITE);
  });

  it("is shut by Escape", async () => {
    await visit(world, "gifts");
    await key("Escape");

    expect(seek(PAGE)).toBeNull();
    expect(location.pathname).toBe("/");
  });

  it("is shut by the slot that opened it", async () => {
    await visit(world);
    await pressWay("Gifts");
    await pressWay("Gifts");

    expect(seek(PAGE)).toBeNull();
    expect(location.pathname).toBe("/");
  });

  it("is shut by the browser's way back, and opened again by its way forward", async () => {
    await visit(world);
    await pressWay("Diary");
    await go("back");
    const back = [seek(PAGE), location.pathname];
    await go("forward");

    expect(back).toStrictEqual([null, "/"]);
    expect(wordsOf(find(`${PAGE} h2`))).toBe("Diary");
    expect(location.pathname).toBe("/diary");
  });

  it("is the diary when the last line of a sleeping Kotako's card is pressed, and the line then says only when Kotako wakes", async () => {
    const waking = describeWaking(asleep.creature.activity, MORNING) ?? "";
    await visit(asleep);
    const slip = seek("p", `${waking}. Read today’s diary`);
    await press(find("a", "Read today’s diary"));

    expect(waking).toBe("Wakes in 20 minutes");
    expect(slip).not.toBeNull();
    expect(wordsOf(find(`${PAGE} h2`))).toBe("Diary");
    expect(location.pathname).toBe("/diary");
    expect(seek("p", `${waking}.`)).not.toBeNull();
  });

  it("does not hand its trouble on to the next one opened", async () => {
    hushed = hush();
    serve((request) =>
      pathOf(request) === "/api/brain" ? Response.json({}) : outOfReach()
    );
    await visit(world, "brain");
    await settle();
    const troubled = seek(`${PAGE} output`, TROUBLE);
    await pressWay("Diary");
    await settle();

    expect(troubled).not.toBeNull();
    expect(seek(`${PAGE} output`, TROUBLE)).toBeNull();
    expect(
      seek(
        `${PAGE} output`,
        "The diary could not be reached. Try again in a moment."
      )
    ).not.toBeNull();
    expect(seek("canvas")).not.toBeNull();
  });
});

describe("the key in the top corner that puts everything away", () => {
  beforeEach(beenBefore);

  it("puts away everything laid over the reef, and brings it back", async () => {
    await visit(world);
    await press(find(SWITCH));

    const away = [
      seek(MENU),
      seek("meter"),
      seek('button[aria-label="Sound"]'),
      seek("p", describeDoing(world.creature.activity)),
      seek(ACCOUNT),
    ];

    const pressed = find(SWITCH).getAttribute("aria-pressed");
    await press(find(SWITCH));

    expect(away).toStrictEqual([null, null, null, null, null]);
    expect(pressed).toBe("true");
    expect(seek(MENU)).not.toBeNull();
    expect(seek(ACCOUNT)).not.toBeNull();
    expect(document.querySelectorAll("meter")).toHaveLength(7);
    expect(find(SWITCH).getAttribute("aria-pressed")).toBe("false");
  });

  it("leaves the reef, what Kotako is thinking, the word that touch is lost and the word that sound is off", async () => {
    await visit({ ...world, thought: "A test thought." });
    await closeLine();
    await press(find(SWITCH));

    expect(seek("canvas")).not.toBeNull();
    expect(seek("output", LOST)).not.toBeNull();
    expect(seek('section[aria-label="Sound"]')).not.toBeNull();
    expect(await bubblesOver()).toStrictEqual(["A test thought."]);
  });

  it("puts an open page away with the rest", async () => {
    await visit(world, "diary");
    await press(find(SWITCH));

    expect(seek(PAGE)).toBeNull();
    expect(seek(MENU)).toBeNull();
    expect(location.pathname).toBe("/");
    expect(document.title).toBe(SITE);
  });

  it("begins with everything put away on a narrow screen, and is the way to the rest", async () => {
    narrow();
    await visit(world);
    const atFirst = [seek(MENU), seek("meter")];
    const pressed = find(SWITCH).getAttribute("aria-pressed");
    await press(find(SWITCH));

    expect(atFirst).toStrictEqual([null, null]);
    expect(pressed).toBe("true");
    expect(seek(MENU)).not.toBeNull();
    expect(document.querySelectorAll("meter")).toHaveLength(7);
  });

  it("has the rest out on a narrow screen when the address asked for a page, to be read by", async () => {
    narrow();
    await visit(world, "diary");
    const reading = [seek(PAGE) !== null, seek(MENU) !== null];
    await press(find(`${PAGE} button[aria-label="Close"]`));

    expect(reading).toStrictEqual([true, true]);
    expect(seek(MENU)).toBeNull();
    expect(find(SWITCH).getAttribute("aria-pressed")).toBe("true");
  });
});

/** What the server says the visitor's fish is. */
const becomeFish = async (): Promise<void> => {
  await sendMessage(
    JSON.stringify({ glass: 3, id: "mine", type: "kotako:you", why: null })
  );
};

describe("being a fish on the reef", () => {
  afterEach(() => {
    sent.length = 0;
  });

  it("swims a fish where the reef is tapped, and after Kotako when Kotako is", async () => {
    await visit(world);
    await openLine();
    await becomeFish();
    await act(() => {
      scene().onTap?.({ at: { x: 10, y: 20 }, kotako: false });
      scene().onTap?.({ kotako: true });
    });

    expect(sent.map((text) => JSON.parse(text))).toStrictEqual([
      { do: "swim", to: { x: 10, y: 20 }, type: "kotako:ask" },
      { do: "follow", type: "kotako:ask" },
    ]);
    expect(seek('section[aria-label="Your fish"]')).not.toBeNull();
  });

  it("does nothing with a tap for a visitor who is not a fish", async () => {
    await visit(world);
    await act(() => {
      scene().onTap?.({ kotako: true });
    });

    expect(sent).toStrictEqual([]);
    expect(scene().visitors).toStrictEqual({
      fish: [],
      riding: false,
      yours: null,
    });
  });

  it("has the camera ride behind the visitor's fish, and stop", async () => {
    await visit(world);
    await openLine();
    await becomeFish();
    await press(find('button[aria-label="Ride behind your fish"]'));
    const riding = scene().visitors?.riding;
    await press(find('button[aria-label="Back to watching Kotako"]'));

    expect(riding).toBeTruthy();
    expect(scene().visitors?.riding).toBeFalsy();
  });
});
