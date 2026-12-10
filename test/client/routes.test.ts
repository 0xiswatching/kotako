import { describe, expect, it } from "bun:test";

import {
  ACCOUNT,
  DOCS,
  PAGES,
  PANELS,
  hrefFor,
  pageFor,
  panelFor,
} from "../../src/client/routes.ts";

describe("which page an address is for", () => {
  it("is the reef for the bare address", () => {
    expect(pageFor("/")).toBe("reef");
  });

  it("is each page for its own address, with or without a closing slash", () => {
    expect(pageFor("/diary")).toBe("diary");
    expect(pageFor("/memories/")).toBe("memories");
    expect(pageFor("/brain")).toBe("brain");
    expect(pageFor("/gifts")).toBe("gifts");
    expect(pageFor("/gallery")).toBe("gallery");
  });

  it("is the admin page for its address, which the menu does not list", () => {
    expect(pageFor("/admin")).toBe("admin");
    expect(PAGES.map((page) => page.href)).not.toContain("/admin");
  });

  it("has the studio only while the reef is being built", () => {
    expect(pageFor("/studio")).toBeNull();
    expect(pageFor("/studio/")).toBeNull();
    expect(pageFor("/studio", true)).toBe("studio");
    expect(PAGES.map((page) => page.href)).not.toContain("/studio");
  });

  it("is no page for anything else", () => {
    expect(pageFor("/diary/yesterday")).toBeNull();
    expect(pageFor("/Diary")).toBeNull();
    expect(pageFor("")).toBeNull();
  });

  it("has every page in the menu once", () => {
    const addresses = PAGES.map((page) => page.href);

    expect(new Set(addresses).size).toBe(PAGES.length);
    expect(addresses.map((href) => pageFor(href))).toStrictEqual(
      PAGES.map((page) => page.id)
    );
  });
});

describe("which panel an address opens over the reef", () => {
  it("opens none for the reef itself", () => {
    expect(panelFor("/")).toBeNull();
    expect(PANELS.map((panel) => panel.id)).not.toContain("reef");
  });

  it("opens each panel from its own address", () => {
    expect(panelFor("/diary")).toBe("diary");
    expect(panelFor("/gifts/")).toBe("gifts");
    expect(PANELS.map((panel) => panelFor(panel.href))).toStrictEqual(
      PANELS.map((panel) => panel.id)
    );
  });

  it("opens none for a page that is apart from the reef, or for no page", () => {
    expect(panelFor("/admin")).toBeNull();
    expect(panelFor("/nowhere")).toBeNull();
  });

  it("gives each panel its address, and the reef the bare one", () => {
    expect(hrefFor(null)).toBe("/");
    expect(hrefFor("memories")).toBe("/memories");
    expect(PANELS.map((panel) => hrefFor(panel.id))).toStrictEqual(
      PANELS.map((panel) => panel.href)
    );
  });
});

describe("the docs", () => {
  it("are apart from the viewer: no page of its own, and no panel", () => {
    expect(pageFor(DOCS.href)).toBeNull();
    expect(panelFor(DOCS.href)).toBeNull();
    expect(PAGES.map((page) => page.href)).not.toContain(DOCS.href);
  });
});

describe("the way to Kotako's account on X", () => {
  it("is somewhere else, and no page or panel of the viewer", () => {
    expect(ACCOUNT.href).toBe("https://x.com/kotakoworld");
    expect(ACCOUNT.label).toBe("Kotako on X");
    expect(pageFor(new URL(ACCOUNT.href).pathname)).toBeNull();
  });
});
