import { describe, expect, it } from "bun:test";

import { XLink } from "../../../src/client/hud/x-link.tsx";
import { ACCOUNT } from "../../../src/client/routes.ts";
import { draw, withPage } from "../page.ts";
import { found, named, wordsOf } from "./on-the-page.ts";

withPage();

describe("the way to Kotako's account on X", () => {
  it("leads to the account, in a tab of its own", async () => {
    const within = await draw(<XLink />);
    const link = named(within, "Kotako on X, in a new tab");

    expect(link.getAttribute("href")).toBe(ACCOUNT.href);
    expect(link.getAttribute("href")).toBe("https://x.com/kotakoworld");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("has a mark printed on it solid, which a screen reader is not told of", async () => {
    const within = await draw(<XLink />);
    const link = named(within, "Kotako on X, in a new tab");
    const mark = found(link.querySelector("svg"));

    expect(mark.getAttribute("aria-hidden")).toBe("true");
    expect(mark.getAttribute("viewBox")).toBe("0 0 24 24");
    expect(mark.querySelectorAll("path")).toHaveLength(1);
    expect(link.textContent).toBe("");
  });

  it("names itself for whoever points at it, over it and in from the end of the bar", async () => {
    const within = await draw(<XLink />);
    const tip = found(within.querySelector("p"));

    expect(wordsOf(within, "p")).toStrictEqual(["Kotako on X"]);
    expect(tip.dataset.side).toBe("above");
    expect(tip.dataset.edge).toBe("page-end");
  });
});
