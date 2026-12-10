import { afterEach, describe, expect, it } from "bun:test";

import { act } from "react";

import { Panel } from "../../../src/client/hud/panel.tsx";
import { draw, key, press, withPage } from "../page.ts";
import { found, named, worded } from "./on-the-page.ts";

withPage();

/** How many times each way of shutting the panel has been asked for. */
const shut = { another: 0, times: 0 };

const onClose = (): void => {
  shut.times += 1;
};

const onCloseAnother = (): void => {
  shut.another += 1;
};

interface IslandProps {
  /** Whether the panel is open over the reef. */
  open: boolean;
  /** Whether the button that opens it is still on the page. */
  button?: boolean;
  stamp?: string | null;
  onClose?: () => void;
}

/** The reef's page: a button of its own, and the panel while it is open. */
const Reef = ({
  open,
  button = true,
  stamp = null,
  onClose: close = onClose,
}: IslandProps) => (
  <>
    {button ? <button type="button">Open the diary</button> : null}
    {open ? (
      <Panel onClose={close} stamp={stamp} title="Diary">
        <p>What a test wrote in it.</p>
      </Panel>
    ) : null}
  </>
);

describe("a page of the almanac, open over the reef", () => {
  afterEach(() => {
    shut.another = 0;
    shut.times = 0;
  });

  it("is a dialog that takes its name from the title at its top", async () => {
    const within = await draw(<Reef open />);
    const panel = found(within.querySelector("dialog"));

    const title = document.querySelector(
      `#${panel.getAttribute("aria-labelledby")}`
    );

    expect(panel.open).toBeTruthy();
    expect(title?.tagName).toBe("H2");
    expect(title?.textContent).toBe("Diary");
  });

  it("shows what it was given under its name", async () => {
    const within = await draw(<Reef open />);
    const panel = found(within.querySelector("dialog"));

    expect(panel.textContent).toBe("DiaryWhat a test wrote in it.");
  });

  it("prints a stamp beside its name when it has one, as decoration", async () => {
    const within = await draw(<Reef open stamp="/stamps/test.webp" />);
    const stamp = found(within.querySelector("header img"));

    expect(stamp.getAttribute("src")).toBe("/stamps/test.webp");
    expect(stamp.getAttribute("alt")).toBe("");
  });

  it("prints no stamp when it has none", async () => {
    const within = await draw(<Reef open />);

    expect(within.querySelector("header img")).toBeNull();
  });

  it("has the reef printed at its foot, under what it was given, as decoration", async () => {
    const within = await draw(<Reef open />);
    const foot = found(within.querySelector("dialog img"));

    expect(foot.getAttribute("alt")).toBe("");
    expect(foot.previousSibling?.textContent).toBe("What a test wrote in it.");
  });

  it("asks to be shut when its cross is pressed", async () => {
    const within = await draw(<Reef open />);
    await press(named(within, "Close"));

    expect(shut.times).toBe(1);
  });

  it("is not shut by an Escape that only cancels words being composed", async () => {
    await draw(<Reef open />);

    await act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", {
          bubbles: true,
          isComposing: true,
          key: "Escape",
        })
      );
    });

    expect(shut.times).toBe(0);
  });

  it("asks to be shut at Escape, and at no other key", async () => {
    await draw(<Reef open />);
    await key("Enter");
    const before = shut.times;
    await key("Escape");

    expect(before).toBe(0);
    expect(shut.times).toBe(1);
  });

  it("takes whoever opened it inside, and puts them back when it shuts", async () => {
    const within = await draw(<Reef open={false} />);
    const button = worded(within, "button", "Open the diary");
    button.focus();
    await draw(<Reef open />, within);
    const panel = found(within.querySelector("dialog"));
    const inside = document.activeElement;
    await draw(<Reef open={false} />, within);

    expect(inside).toBe(panel);
    expect(document.activeElement).toBe(button);
  });

  it("puts nobody back on a button that has gone by the time it shuts", async () => {
    const within = await draw(<Reef open={false} />);
    worded(within, "button", "Open the diary").focus();
    await draw(<Reef open />, within);
    await draw(<Reef button={false} open />, within);
    await draw(<Reef button={false} open={false} />, within);

    expect(document.activeElement).toBe(document.body);
  });

  it("is shut the way it was last told to be", async () => {
    const within = await draw(<Reef open />);
    await draw(<Reef onClose={onCloseAnother} open />, within);
    await key("Escape");

    expect(shut).toStrictEqual({ another: 1, times: 0 });
  });

  it("no longer listens for Escape once it has been shut", async () => {
    const within = await draw(<Reef open />);
    await draw(<Reef open={false} />, within);
    await key("Escape");

    expect(shut.times).toBe(0);
  });
});
