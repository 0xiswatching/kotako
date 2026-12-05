import { defineConfig } from "oxfmt";
import ultracite from "ultracite/oxfmt";

export default defineConfig({
  ...ultracite,
  // Astro files (the viewer's pages) are formatted too. Astro 7 brings the
  // compiler this needs, and drops the same whitespace Oxfmt assumes.
  astro: true,
  // The changelog is written by Changesets, in its own way.
  ignorePatterns: [...ultracite.ignorePatterns, "CHANGELOG.md"],
});
