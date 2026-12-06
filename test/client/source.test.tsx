import { describe, expect, it } from "bun:test";

import { Source } from "../../src/client/source.tsx";
import { draw, withPage } from "./page.ts";
import { find, wordsOf } from "./pages/find.ts";

/** A page on the web, for Pikku to have read. */
const READ = "https://www.example.com/capybaras?page=2";

withPage();

describe("the link beside something that happened", () => {
  it("goes to the gallery for something Pikku made, and stays on this site", async () => {
    await draw(<Source link="/gallery" />);
    const link = find("a");

    expect(wordsOf(link)).toBe("See it in the gallery");
    expect(link.getAttribute("href")).toBe("/gallery");
    expect(link.getAttribute("target")).toBeNull();
    expect(link.getAttribute("rel")).toBeNull();
  });

  it("goes to a page Pikku read, and names the site it is on", async () => {
    await draw(<Source link={READ} />);
    const link = find("a");

    expect(wordsOf(link)).toBe("Read it on example.com");
    expect(link.getAttribute("href")).toBe(READ);
  });

  it("opens a page Pikku read apart from this site, and passes nothing on", async () => {
    await draw(<Source link={READ} />);
    const link = find("a");

    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer nofollow");
  });

  it("keeps the whole of a site's name but a leading www", async () => {
    await draw(<Source link="https://news.example.org/www.html" />);

    expect(wordsOf(find("a"))).toBe("Read it on news.example.org");
  });

  it("gives no link to anything but a page on the open web", async () => {
    const links: (Element | null)[] = [];

    for (const link of [
      "somewhere or other",
      // An address that runs a script, put together here as the linter
      // will not have one written out.
      ["javascript", "void 0"].join(":"),
      "data:text/html,hello",
      "ftp://example.com/capybaras",
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- one page, drawn in turn
      const within = await draw(<Source link={link} />);
      links.push(within.querySelector("a"));
    }

    expect(links).toStrictEqual([null, null, null, null]);
  });
});
