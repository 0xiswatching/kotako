import { defineConfig } from "oxlint";
import antiSlop from "ultracite/oxlint/anti-slop";
import astro from "ultracite/oxlint/astro";
import core from "ultracite/oxlint/core";
import react from "ultracite/oxlint/react";
import vitest from "ultracite/oxlint/vitest";

export default defineConfig({
  env: core.env,
  extends: [core, astro, react, vitest, antiSlop],
  ignorePatterns: core.ignorePatterns,
  // The preset's rules that the code does not pass yet. Each one leaves this
  // list in the commit that brings the code up to it.
  rules: {
    "anti-slop/no-shape-in-symbol-names": "off",
  },
});
