import { describe, expect, it } from "bun:test";

import { isWorlds } from "../../src/server/paths.ts";

/** The paths among these that the world would answer. */
const worlds = (paths: readonly string[]): string[] =>
  paths.filter((path) => isWorlds(path));

describe("whose a request is", () => {
  it("gives the world the live connection and its own pages", () => {
    const paths = [
      "/agents/creature-agent/pikku",
      "/api/diary",
      "/api/brain",
      "/api/memories",
      "/api/gallery",
      "/api/gallery/3.png",
      "/api/gifts",
      "/api/gifts/mine",
      "/api/admin",
      "/api/admin/pause",
    ];

    expect(worlds(paths)).toStrictEqual(paths);
  });

  it("leaves the docs' assistant, JSON and search to the site", () => {
    expect(
      worlds([
        "/api/ask",
        "/api/docs/search",
        "/api/docs/pages.json",
        "/api/docs/pages/docs/mind/loop.json",
      ])
    ).toStrictEqual([]);
  });

  it("leaves every page and file to the site", () => {
    expect(
      worlds([
        "/",
        "/diary",
        "/docs",
        "/docs/mind/loop",
        "/og.png",
        "/favicon.svg",
        "/agents",
        "/api",
      ])
    ).toStrictEqual([]);
  });

  it("gives the world anything else under /api/, to be refused there", () => {
    const paths = ["/api/asking", "/api/ask/more", "/api/docs", "/api/"];
    expect(worlds(paths)).toStrictEqual(paths);
  });
});
