import { describe, expect, it } from "vitest";

import { PAGES, pageFor } from "../../src/client/routes.ts";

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
