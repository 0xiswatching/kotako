import { describe, expect, it } from "vitest";

import {
  DOCS,
  SUPPORT,
  PAGES,
  PANELS,
  hrefFor,
  pageFor,
  panelFor,
} from "../../src/client/routes.ts";

/** The files the site is built from, which Blume makes a page of each. */
const BUILT = Object.keys(import.meta.glob("../../pages/**/*.astro"));

const isBuilt = (file: string): boolean =>
  BUILT.includes(`../../pages/${file}`);

describe("which page an address is for", () => {
  it("is the island for the bare address", () => {
    expect(pageFor("/")).toBe("island");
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

  it("has the studio only while the island is being built", () => {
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

describe("which panel an address opens over the island", () => {
  it("opens none for the island itself", () => {
    expect(panelFor("/")).toBeNull();
    expect(PANELS.map((panel) => panel.id)).not.toContain("island");
  });

  it("opens each panel from its own address", () => {
    expect(panelFor("/diary")).toBe("diary");
    expect(panelFor("/gifts/")).toBe("gifts");
    expect(PANELS.map((panel) => panelFor(panel.href))).toStrictEqual(
      PANELS.map((panel) => panel.id)
    );
  });

  it("opens none for a page that is apart from the island, or for no page", () => {
    expect(panelFor("/admin")).toBeNull();
    expect(panelFor("/nowhere")).toBeNull();
  });

  it("gives each panel its address, and the island the bare one", () => {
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

describe("the way to support Pikku", () => {
  it("is somewhere else, and no page or panel of the viewer", () => {
    expect(SUPPORT.href).toBe("https://github.com/sponsors/haydenbleasel");
    expect(SUPPORT.label).toBe("Support Pikku");
    expect(pageFor(new URL(SUPPORT.href).pathname)).toBeNull();
  });
});

describe("the pages the site is built from", () => {
  it("has one for every address in the menu", () => {
    const missing = PAGES.map((page) =>
      page.href === "/" ? "index.astro" : `${page.href.slice(1)}.astro`
    ).filter((file) => !isBuilt(file));

    expect(missing).toStrictEqual([]);
  });

  it("has one each for the admin page and the studio, kept out of the sitemap", () => {
    expect(isBuilt("admin/[...view].astro")).toBeTruthy();
    expect(isBuilt("studio/[...view].astro")).toBeTruthy();
  });
});
