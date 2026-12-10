import { afterEach, describe, expect, it } from "bun:test";
import { once } from "node:events";

import type { CardLine } from "../../../src/client/postcard/line.ts";
import { postOf } from "../../../src/client/postcard/line.ts";
import { Postcard, canShare } from "../../../src/client/postcard/postcard.tsx";
import { found, named, worded, wordsOf } from "../hud/on-the-page.ts";
import { draw, key, press as pressOn, settle, withPage } from "../page.ts";
import { pressWith, withPress } from "./press.ts";

withPage();

withPress();

const LINE: CardLine = { day: 12, text: "who moved my shell", written: true };

/** What was handed to another app, as the browser was asked to hand it. */
interface Shared {
  files?: File[];
  text?: string;
  url?: string;
}

/**
 * Gives the browser a way to hand a picture to another app, as a phone's
 * has, and returns what it was handed. `refusing` has whoever was offered
 * it change their mind.
 */
const sharing = (refusing = false): Shared[] => {
  const shared: Shared[] = [];

  Object.defineProperty(navigator, "canShare", {
    configurable: true,
    value: ({ files }: Shared): boolean => files !== undefined,
  });

  Object.defineProperty(navigator, "share", {
    configurable: true,
    value: (what: Shared): Promise<void> => {
      shared.push(what);

      return refusing
        ? Promise.reject(new DOMException("No.", "AbortError"))
        : Promise.resolve();
    },
  });

  return shared;
};

afterEach(() => {
  Reflect.deleteProperty(navigator, "canShare");
  Reflect.deleteProperty(navigator, "share");
});

/** Opens a postcard of a line, and waits for it to be printed. */
const open = async (
  line: CardLine = LINE,
  onClose: () => void = () => {
    // Nobody is waiting to hear.
  }
): Promise<HTMLElement> => {
  const within = await draw(<Postcard line={line} onClose={onClose} />);
  await settle();

  return within;
};

describe("a postcard's sheet", () => {
  it("opens over everything else, under its name", async () => {
    pressWith();
    const within = await open();
    const sheet = found(within.querySelector("dialog"));

    expect(sheet.open).toBeTruthy();
    expect(wordsOf(within, "h2")).toStrictEqual(["A postcard from the reef"]);
    expect(sheet.getAttribute("aria-labelledby")).toBe("postcard-title");
  });

  it("says it is printing until the card is ready", async () => {
    pressWith({ print: () => Promise.race<Response>([]) });
    const within = await open();

    expect(wordsOf(within, "output")).toStrictEqual(["Printing…"]);
    expect(within.querySelector("img")).toBeNull();
  });

  it("shows the card as it will be saved, and says what it shows", async () => {
    pressWith();
    const within = await open();
    const card = found(within.querySelector("img"));

    expect(card.getAttribute("src")?.startsWith("blob:")).toBeTruthy();
    expect(card.getAttribute("alt")).toBe(
      "A postcard of what Kotako wrote in ink on day 12: “who moved my shell”"
    );
    expect(wordsOf(within, "output")).toStrictEqual([]);
  });

  it("says so when the browser cannot print it, and offers nothing to do with it", async () => {
    pressWith({ draws: false });
    const within = await open();

    expect(wordsOf(within, "output")).toStrictEqual([
      "This browser could not print the card. The line is in the diary all the same.",
    ]);
    expect(wordsOf(within, "a")).toStrictEqual([]);
  });

  it("prints nothing onto a sheet that was shut while it was printing", async () => {
    const gate = new EventTarget();

    const press = pressWith({
      print: async () => {
        await once(gate, "open");

        return new Response("the print");
      },
    });

    const within = await draw(
      <Postcard
        line={LINE}
        onClose={() => {
          // Nobody is waiting to hear.
        }}
      />
    );

    await draw(null, within);
    gate.dispatchEvent(new Event("open"));
    await settle();

    expect(press.saved).toHaveLength(1);
    expect(within.querySelector("img")).toBeNull();
  });
});

describe("what can be done with a postcard", () => {
  it("is saving it, under a name for its day, where a browser cannot hand it on", async () => {
    pressWith();
    const within = await open();
    const save = worded(within, "a", "Save the picture");
    const card = found(within.querySelector("img"));

    expect(save.getAttribute("download")).toBe("kotako-day-12.png");
    expect(save.getAttribute("href")).toBe(card.getAttribute("src"));
    expect(wordsOf(within, "button")).toStrictEqual(["Close"]);
  });

  it("is beginning a post on X with the line in it, in a tab of its own", async () => {
    pressWith();
    const within = await open();
    const post = named(within, "Post on X, in a new tab");
    const address = new URL(post.getAttribute("href") ?? "");

    expect(address.searchParams.get("text")).toBe(postOf(LINE));
    expect(address.searchParams.get("url")).toBe(location.origin);
    expect(post.getAttribute("target")).toBe("_blank");
    expect(post.getAttribute("rel")).toBe("noopener noreferrer");
    expect(wordsOf(within, "p")).toStrictEqual([
      "X takes a picture only from you: save this one, then add it to the post.",
    ]);
  });

  it("is handing it to another app, with the line and the site, where a browser can", async () => {
    pressWith();
    const shared = sharing();
    const within = await open();
    await pressOn(worded(within, "button", "Share"));

    expect(shared).toHaveLength(1);
    expect(
      shared[0]?.files?.map((file) => [file.name, file.type])
    ).toStrictEqual([["kotako-day-12.png", "image/png"]]);
    expect(shared[0]?.text).toBe(postOf(LINE));
    expect(shared[0]?.url).toBe(location.origin);
  });

  it("takes it quietly when whoever was offered it changes their mind", async () => {
    pressWith();
    const shared = sharing(true);
    const within = await open();
    await pressOn(worded(within, "button", "Share"));
    await settle();

    expect(shared).toHaveLength(1);
    expect(found(within.querySelector("img"))).toBeDefined();
  });

  it("is told apart by whether the browser says it can share a file", () => {
    const file = new File(["a card"], "card.png");

    expect(canShare(file)).toBeFalsy();
    sharing();
    expect(canShare(file)).toBeTruthy();
  });
});

describe("shutting a postcard", () => {
  it("is done by its button", async () => {
    pressWith();
    let shut = 0;

    const within = await open(LINE, () => {
      shut += 1;
    });

    await pressOn(worded(within, "button", "Close"));

    expect(shut).toBe(1);
  });

  it("is done when the browser shuts the sheet, as at Escape", async () => {
    pressWith();
    let shut = 0;

    const within = await open(LINE, () => {
      shut += 1;
    });

    found(within.querySelector("dialog")).dispatchEvent(new Event("close"));

    expect(shut).toBe(1);
  });

  it("keeps Escape from whatever is open under it, and lets other keys by", async () => {
    pressWith();
    const heard: string[] = [];

    const hear = (event: KeyboardEvent): void => {
      heard.push(event.key);
    };

    document.addEventListener("keydown", hear);
    const within = await open();
    const sheet = found(within.querySelector("dialog"));
    await key("Escape", sheet);
    await key("a", sheet);
    document.removeEventListener("keydown", hear);

    expect(heard).toStrictEqual(["a"]);
  });

  it("gives back the picture's address when it is put away", async () => {
    pressWith();
    const given: string[] = [];
    const { revokeObjectURL } = URL;

    URL.revokeObjectURL = (address: string): void => {
      given.push(address);
    };

    const within = await open();
    const address = found(within.querySelector("img")).getAttribute("src");
    await draw(null, within);
    URL.revokeObjectURL = revokeObjectURL;

    expect(given).toStrictEqual([address ?? ""]);
  });
});
