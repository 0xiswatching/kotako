import { describe, expect, it } from "bun:test";

import { InkFilters } from "../../../src/client/hud/ink.tsx";
import { draw, withPage } from "../page.ts";
import { found } from "./on-the-page.ts";

withPage();

describe("how ink hangs in the water over the reef", () => {
  it("is one filter, by the name the stylesheet draws with", async () => {
    const within = await draw(<InkFilters />);

    const names = [...within.querySelectorAll("filter")].map((filter) =>
      filter.getAttribute("id")
    );

    expect(names).toStrictEqual(["ink-cloud"]);
  });

  it("takes up no room on the page, and is nothing to a screen reader", async () => {
    const within = await draw(<InkFilters />);
    const holder = found(within.querySelector("svg"));

    expect(holder.getAttribute("aria-hidden")).toBe("true");
    expect(holder.textContent).toBe("");
  });
});
