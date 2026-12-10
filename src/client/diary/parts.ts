import type { DiaryEntry } from "../../world/pages.ts";

/**
 * The two parts of a day in the diary. What was on Kotako's mind is kept
 * apart from the comings and goings, which there are a great many more of.
 */
export const PARTS = ["thoughts", "events"] as const;

export type Part = (typeof PARTS)[number];

export const PART_LABELS: Readonly<Record<Part, string>> = {
  events: "Events",
  thoughts: "Thoughts",
};

/**
 * What is Kotako's own: what Kotako thought and said, what came of an idea
 * at the old computer or the workbench, and what Kotako wrote on X.
 */
const OF_THE_MIND: ReadonlySet<DiaryEntry["kind"]> = new Set([
  "thought",
  "said",
  "read",
  "made",
  "posted",
]);

/**
 * The lines of a day that belong to one part of it. Everything that
 * happened is an event, so what Kotako said, read, made and posted is in
 * both.
 */
export const partOf = (
  entries: readonly DiaryEntry[],
  part: Part
): DiaryEntry[] =>
  entries.filter((entry) =>
    part === "thoughts" ? OF_THE_MIND.has(entry.kind) : entry.kind !== "thought"
  );
