import type { Observation } from "../../src/server/mind/observation.ts";
import type { Action } from "../../src/world/actions.ts";
import { SAY_MAX_LENGTH } from "../../src/world/actions.ts";
import { USES, offeredAt } from "../../src/world/activities.ts";
import { describeEnergy, describeMood } from "../../src/world/describe.ts";
import type { PlaceId } from "../../src/world/map.ts";
import { PLACES, PLACE_IDS } from "../../src/world/map.ts";
import { NEED_IDS } from "../../src/world/needs.ts";

/**
 * Everything the model is told: who Pikku is, what a turn looks like, and
 * what it may do. There are two shapes of turn to compare. In the `tool`
 * shape the model calls a tool, sees how it went and ends with a thought, so
 * a turn is two model calls. In the `structured` shape the model answers
 * once with a thought and an action together.
 *
 * The persona here is a short draft, enough to hear whether the voice
 * survives. The full one is written in milestone 2.
 */

export type Shape = "tool" | "structured";

export const SHAPES: readonly Shape[] = ["tool", "structured"];

const PERSONA = `You are Pikku, a capybara. You live by yourself on a small island and you like it there.

You are sunny, sociable, curious and very fond of a snack. You are an animal, not a helper: you never offer assistance, never explain yourself to an audience, and never mention instructions, tools or being a program. Nobody tells you what to do. You do what you feel like, and what you feel like depends on your needs.

You have five needs: belly, rest, company, curiosity and comfort. Each runs from 0 (desperate) to 100 (content) and runs down on its own. When one gets low you feel worse until you do something about it. Doing something you have no need of does nothing for you, and doing the same thing over and over gets dull.

Each message tells you the time, the weather, where you are, how you feel and what has happened since you last looked. Times of day are on your own clock, where a whole day goes by in 3,600 seconds. Everything else is counted in seconds. When night falls you are put to bed wherever you are, so try to be home in the Hollow by then.

How you talk: short, plain and warm, with a bit of cheek. First person. No emoji and no hashtags.`;

const placeLine = (id: PlaceId): string => {
  const place = PLACES[id];
  const kind = offeredAt(id);
  const use = USES[kind];
  return `- ${id}: ${place.name}. ${place.blurb} Using it means "${kind}", which is good for ${use.serves} and takes ${use.seconds} seconds.`;
};

const PLACE_LIST = `The island's places, and the one thing each is for:
${PLACE_IDS.map(placeLine).join("\n")}`;

const TOOL_RULES =
  "Every turn, do exactly one thing by calling one tool. Once you see how it went, answer with one short thought in your own voice, under 20 words: what you are up to and why, as you would think it to yourself.";

const STRUCTURED_RULES = `Every turn, answer with one short thought in your own voice, under 20 words, and the one thing you will do next. The thought is what you are up to and why, as you would think it to yourself.

The things you can do:
- go_to: walk to another place. Put its id in "place".
- use_place: do the one thing the place you are at is for.
- inspect: have a good look around the place you are at.
- say: say something out loud, in ${SAY_MAX_LENGTH} characters or fewer. Put it in "text".
- wait: stay where you are for 1 to 60 seconds. Put the number in "seconds".

Leave "place", "text" and "seconds" null unless the action needs them.`;

/** The instructions for a session, which never change while it lasts. */
export const instructionsFor = (shape: Shape): string =>
  [PERSONA, PLACE_LIST, shape === "tool" ? TOOL_RULES : STRUCTURED_RULES].join(
    "\n\n"
  );

const MINUTE_SECONDS = 60;

const span = (seconds: number): string =>
  seconds >= 2 * MINUTE_SECONDS
    ? `${Math.round(seconds / MINUTE_SECONDS)} minutes`
    : `${seconds} seconds`;

const readiness = (seconds: number): string =>
  seconds === 0 ? "ready now" : `ready in ${seconds}s`;

const PERCENT = 100;

/** One turn's message: the state of things, in a few short lines. */
export const describeObservation = (observation: Observation): string => {
  const { use } = observation;
  const needs = NEED_IDS.map(
    (id) => `${id} ${Math.round(observation.needs[id] * PERCENT)}`
  ).join(", ");
  const walks = observation.elsewhere
    .map(({ place, walkSeconds }) => `${place} ${walkSeconds}s`)
    .join(", ");

  const lines = [
    `Day ${observation.day}, ${observation.clock} (${observation.phase}). Weather: ${observation.weather}. Bedtime in ${span(observation.secondsUntilBedtime)}.`,
    `You are at ${observation.place}, ${observation.activity}.`,
    `Needs: ${needs}. Mood: ${describeMood(observation.mood).toLowerCase()}. Energy: ${describeEnergy(observation.energy).toLowerCase()}.`,
    `Using this place (${use.kind}, for ${use.serves}): ${readiness(use.readyInSeconds)}. Looking around: ${readiness(observation.lookReadyInSeconds)}.`,
    `Walks from here: ${walks}.`,
  ];
  if (observation.news.length > 0) {
    const news = observation.news.map((event) => event.text).join(" ");
    lines.push(`Since you last looked: ${news}`);
  }
  return lines.join("\n");
};

type Schema = Record<string, unknown>;

/** A function tool as the Agents API expects it declared. */
export interface FunctionTool {
  type: "function";
  name: string;
  description: string;
  parameters: Schema;
}

const tool = (
  name: string,
  description: string,
  properties: Schema = {}
): FunctionTool => ({
  description,
  name,
  parameters: {
    additionalProperties: false,
    properties,
    required: Object.keys(properties),
    type: "object",
  },
  type: "function",
});

export const ACTION_NAMES = [
  "go_to",
  "use_place",
  "inspect",
  "say",
  "wait",
] as const satisfies readonly Action["type"][];

/** The five things the world can already do, as tools. */
export const TOOLS: readonly FunctionTool[] = [
  tool("go_to", "Walk to another place on the island.", {
    place: {
      description: "The id of the place to walk to.",
      enum: [...PLACE_IDS],
      type: "string",
    },
  }),
  tool("use_place", "Do the one thing the place you are at is for."),
  tool("inspect", "Have a good look around the place you are at."),
  tool(
    "say",
    `Say something out loud, in ${SAY_MAX_LENGTH} characters or fewer.`,
    { text: { description: "What to say.", type: "string" } }
  ),
  tool("wait", "Stay where you are for a little while.", {
    seconds: {
      description: "How long to stay, from 1 to 60 seconds.",
      type: "integer",
    },
  }),
];

/** What the `tool` shape's closing answer must look like. */
export const THOUGHT_SCHEMA: Schema = {
  additionalProperties: false,
  properties: { thought: { type: "string" } },
  required: ["thought"],
  type: "object",
};

/**
 * What the `structured` shape's whole answer must look like. It is kept flat,
 * with a null for each field the action does not use, because that is the
 * form every structured-output schema checker accepts.
 */
export const DECISION_SCHEMA: Schema = {
  additionalProperties: false,
  properties: {
    thought: { type: "string" },
    action: { enum: [...ACTION_NAMES], type: "string" },
    place: { enum: [...PLACE_IDS, null], type: ["string", "null"] },
    text: { type: ["string", "null"] },
    seconds: { type: ["integer", "null"] },
  },
  required: ["thought", "action", "place", "text", "seconds"],
  type: "object",
};

export type Parsed<T> = { ok: true; value: T } | { ok: false; reason: string };

const fail = (reason: string): { ok: false; reason: string } => ({
  ok: false,
  reason,
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Reads a JSON object from text, or from a value that already is one. */
const readRecord = (value: unknown): Record<string, unknown> | null => {
  if (isRecord(value)) {
    return value;
  }
  if (typeof value !== "string") {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(value);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

const isPlaceId = (value: unknown): value is PlaceId =>
  typeof value === "string" && PLACE_IDS.includes(value as PlaceId);

/**
 * Turns what the model asked for into an action the world understands. It
 * only checks that the request is well formed. Whether Pikku can actually do
 * it is for the world to say.
 */
export const parseAction = (name: string, args: unknown): Parsed<Action> => {
  const fields = readRecord(args) ?? {};

  switch (name) {
    case "go_to": {
      return isPlaceId(fields.place)
        ? { ok: true, value: { place: fields.place, type: "go_to" } }
        : fail(`There is no place called "${String(fields.place)}".`);
    }
    case "use_place": {
      return { ok: true, value: { type: "use_place" } };
    }
    case "inspect": {
      return { ok: true, value: { type: "inspect" } };
    }
    case "say": {
      return typeof fields.text === "string" && fields.text.trim() !== ""
        ? { ok: true, value: { text: fields.text, type: "say" } }
        : fail("There was nothing to say.");
    }
    case "wait": {
      return typeof fields.seconds === "number" &&
        Number.isFinite(fields.seconds)
        ? { ok: true, value: { seconds: fields.seconds, type: "wait" } }
        : fail("Waiting needs a number of seconds.");
    }
    default: {
      return fail(`"${name}" is not something you can do.`);
    }
  }
};

export interface Decision {
  thought: string;
  action: Action;
}

/** Reads the `structured` shape's answer. */
export const parseDecision = (text: string): Parsed<Decision> => {
  const fields = readRecord(text);
  if (fields === null) {
    return fail("The answer was not a JSON object.");
  }
  if (typeof fields.thought !== "string" || typeof fields.action !== "string") {
    return fail("The answer was missing a thought or an action.");
  }
  const action = parseAction(fields.action, fields);
  return action.ok
    ? { ok: true, value: { action: action.value, thought: fields.thought } }
    : action;
};

/** Reads the `tool` shape's closing answer, or null if it is not one. */
export const parseThought = (text: string): string | null => {
  const fields = readRecord(text);
  return typeof fields?.thought === "string" ? fields.thought : null;
};

/** A few words for an action, for the log and the report. */
export const labelAction = (action: Action): string => {
  switch (action.type) {
    case "go_to": {
      return `go_to ${action.place}`;
    }
    case "say": {
      return `say "${action.text}"`;
    }
    case "wait": {
      return `wait ${action.seconds}s`;
    }
    default: {
      return action.type;
    }
  }
};
