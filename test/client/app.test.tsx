import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "bun:test";

import type { App as AppPage } from "../../src/client/app.tsx";
import { PANELS } from "../../src/client/routes.ts";
import type { PanelId } from "../../src/client/routes.ts";
import { SITE } from "../../src/client/shell.tsx";
import { asked, draw, serve, settle, withPage } from "./page.ts";
import { find, seek, wordsOf } from "./pages/find.ts";
import { MORNING, found, worldAt } from "./pages/world.ts";
import { handed } from "./scene-stand-in.tsx";

const NOWHERE = "There is nothing here. Kotako is on the reef.";

/**
 * Whether the reef is being built, as the viewer is told it. Whether there
 * is a studio at all is settled when the app is first loaded, so the tests
 * say that it is before they load it.
 */
const BUILDING = "DEV";

const built = process.env[BUILDING];

/** What each page of the almanac is called at its head. */
const NAMES: Readonly<Record<PanelId, string>> = {
  brain: "Who Kotako is",
  diary: "Diary",
  gallery: "Gallery",
  gifts: "Gifts",
  memories: "Memories",
  treasure: "Treasure",
};

const COINLESS = "Nothing is known of a coin on this reef yet.";

/**
 * The address of each page of the almanac that asks the server for what it
 * shows, and which page it is. The page on the treasure asks for nothing.
 */
const ADDRESSES = PANELS.filter(({ id }) => id !== "treasure").map(
  ({ href, id }) => [href, id] as const
);

/** The app, which is loaded once the stand-ins are there. */
let App: typeof AppPage;

/** No page of the almanac can be had: each says so in place of itself. */
const outOfReach = (): Response => new Response(null, { status: 503 });

/** Opens the viewer at an address. */
const openAt = async (address: string): Promise<void> => {
  history.replaceState(null, "", address);
  await draw(<App />);
  // A page that is fetched apart from the rest is there a moment later.
  await settle();
};

withPage();

beforeAll(async () => {
  process.env[BUILDING] = "true";
  ({ App } = await import("../../src/client/app.tsx"));
  // The app fetches the studio apart from the rest. With it fetched once
  // already, a test has only a moment to wait for it.
  await import("../../src/client/pages/studio.tsx");
});

beforeEach(() => {
  process.env[BUILDING] = "true";
  serve(outOfReach);
});

afterEach(() => {
  handed.length = 0;
  localStorage.clear();
  history.replaceState(null, "", "/");
  document.title = "";
});

afterAll(() => {
  if (built === undefined) {
    Reflect.deleteProperty(process.env, BUILDING);
  } else {
    process.env[BUILDING] = built;
  }
});

describe("the viewer's page for an address", () => {
  it("is the reef for the bare address, with nothing open over it", async () => {
    const world = worldAt(MORNING);
    await openAt("/");
    const looking = seek("output", "Looking for Kotako…");
    await found(world);

    expect(looking).not.toBeNull();
    expect(handed.at(-1)?.state).toBe(world);
    expect(seek("dialog")).toBeNull();
    expect(document.title).toBe(SITE);
  });

  it.each(ADDRESSES)(
    "is the reef with a page of the almanac open over it, for %s",
    async (href, id) => {
      await openAt(href);

      expect(seek("output", "Looking for Kotako…")).not.toBeNull();
      expect(wordsOf(find("dialog h2"))).toBe(NAMES[id]);
      expect(document.title).toBe(`${NAMES[id]} · ${SITE}`);
      expect(
        asked.map((request) => new URL(request.url).pathname)
      ).toStrictEqual([`/api/${id}`]);
    }
  );

  it("is the reef with the page on the treasure over it, which asks for nothing", async () => {
    await openAt("/treasure");

    expect(wordsOf(find("dialog h2"))).toBe("Treasure");
    expect(document.title).toBe(`Treasure · ${SITE}`);
    expect(seek("dialog output", COINLESS)).not.toBeNull();
    expect(asked).toStrictEqual([]);
  });

  it("is the same page for an address with a closing slash", async () => {
    await openAt("/gallery/");

    expect(wordsOf(find("dialog h2"))).toBe("Gallery");
    expect(document.title).toBe(`Gallery · ${SITE}`);
  });

  it("is the admin page for its address, apart from the reef", async () => {
    await openAt("/admin");

    expect(wordsOf(find("main h1"))).toBe("Admin");
    expect(document.title).toBe(`Admin · ${SITE}`);
    expect(find('nav[aria-label="Pages"] a').getAttribute("href")).toBe("/");
    expect(handed).toHaveLength(0);
  });

  it("says there is nothing there for an address that is no page's", async () => {
    await openAt("/diary/yesterday");

    expect(wordsOf(find("main output"))).toBe(NOWHERE);
    expect(document.title).toBe(`Not found · ${SITE}`);
    expect(find('nav[aria-label="Pages"] a').getAttribute("href")).toBe("/");
    expect(handed).toHaveLength(0);
  });
});

describe("the studio's address", () => {
  it("is the studio while the reef is being built, set from the address", async () => {
    await openAt("/studio?doing=sleeping&place=den");

    expect(wordsOf(find("main h1"))).toBe("Studio");
    expect(document.title).toBe(`Studio · ${SITE}`);
    expect(handed.at(-1)?.state.creature.activity).toMatchObject({
      kind: "sleeping",
      placeId: "den",
    });
    expect(find('nav[aria-label="Pages"] a').getAttribute("href")).toBe("/");
  });

  it("is no page at all on the built site", async () => {
    Reflect.deleteProperty(process.env, BUILDING);
    await openAt("/studio");

    expect(wordsOf(find("main output"))).toBe(NOWHERE);
    expect(document.title).toBe(`Not found · ${SITE}`);
    expect(handed).toHaveLength(0);
  });
});
