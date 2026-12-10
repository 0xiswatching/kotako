import { describe, expect, it } from "bun:test";

import type { Thought } from "../../src/server/diary.ts";
import {
  SLEEP_INSTRUCTIONS,
  SLEEP_SCHEMA,
  composeDay,
  createSleeper,
  describeMemory,
  describeNight,
  describeQuestions,
  fitOnly,
  parseProposal,
} from "../../src/server/jobs/sleep.ts";
import type { MemoryState } from "../../src/server/memory/memory.ts";
import { emptyMemory } from "../../src/server/memory/memory.ts";
import { emptyQuestions } from "../../src/server/memory/questions.ts";
import { DAY_MS, MINUTE, dayStartAt } from "../../src/world/clock.ts";
import { describeMood } from "../../src/world/describe.ts";
import type { WorldEvent } from "../../src/world/world.ts";
import type { Answer } from "../fake-claude-api.ts";
import { createFakeApi } from "../fake-claude-api.ts";
import { failureOf } from "./failure.ts";

/** A morning, as Kotako wakes. */
const START = dayStartAt(200 * DAY_MS);
const PRICE = { cached: 0.05, input: 1, output: 5, written: 1.25 };

/** The word for the mood these thoughts are given unless they say otherwise. */
const USUAL = describeMood(0.6).toLowerCase();

const thought = (minutes: number, rest: Partial<Thought>): Thought => ({
  accepted: 1,
  action: "use_place",
  at: START + minutes * MINUTE,
  day: 3,
  energy: 0.2,
  heartbeat: minutes,
  mood: 0.6,
  place: "clams",
  text: "A good nibble.",
  ...rest,
});

const happened = (minutes: number, text: string): WorldEvent => ({
  at: START + minutes * MINUTE,
  kind: "arrived",
  text,
});

const held: MemoryState = {
  ...emptyMemory(),
  memories: [
    {
      id: "m1",
      madeOn: 1,
      recalls: 3,
      strength: 0.7,
      text: "The ferry was late.",
      tier: "long",
      touchedOn: 2,
    },
  ],
  skills: [{ id: "s2", madeOn: 2, text: "A nap only works when I am tired." }],
};

describe("the diary of a day", () => {
  it("puts what happened and what Kotako thought in order", () => {
    const diary = composeDay(
      [thought(2, {}), thought(10, { place: "seep", text: "Thirsty work." })],
      [
        happened(5, "Kotako arrived at the Warm Seep."),
        happened(2, "Kotako woke up."),
      ]
    );

    expect(diary.split("\n")).toStrictEqual([
      "6:02 am: Kotako woke up.",
      `6:02 am, at the Clam Garden, feeling ${USUAL}: "A good nibble." Did: use_place.`,
      "6:05 am: Kotako arrived at the Warm Seep.",
      '6:10 am, at the Warm Seep: "Thirsty work." Did: use_place.',
    ]);
  });

  it("says how Kotako felt whenever that changed", () => {
    const diary = composeDay(
      [
        thought(1, {}),
        thought(2, { mood: -0.6, text: "Nothing is going right." }),
        thought(3, { mood: -0.6, text: "Still nothing." }),
      ],
      []
    );

    const feelings = diary
      .split("\n")
      .map((line) => /feeling (?<word>[a-z ]+):/u.exec(line)?.groups?.word);

    expect(feelings[0]).toBe(USUAL);
    expect(feelings[1]).toBe(describeMood(-0.6).toLowerCase());
    expect(feelings[1]).not.toBe(USUAL);
    expect(feelings[2]).toBeUndefined();
  });

  it("says when something Kotako tried did not work, or nothing was tried", () => {
    const diary = composeDay(
      [
        thought(1, { accepted: 0, action: "go_to shallows" }),
        thought(2, { accepted: null, action: null }),
      ],
      []
    );

    expect(diary).toContain("Tried: go_to shallows, which did not work.");
    expect(diary.split("\n")[1]?.endsWith('"A good nibble."')).toBeTruthy();
  });
});

describe("what the sleeping model is shown", () => {
  it("lists what Kotako remembers, each line with its ID", () => {
    expect(describeMemory(held)).toBe(
      [
        "What Kotako remembers:\n- m1 (lasting): The ferry was late.",
        "What Kotako has worked out:\n- s2: A nap only works when I am tired.",
        "How Kotako has changed:\nNothing yet.",
      ].join("\n\n")
    );
  });

  it("lists how Kotako has changed, and tells a recent memory from a lasting one", () => {
    const changed: MemoryState = {
      ...held,
      memories: [
        ...held.memories,
        {
          id: "m4",
          madeOn: 3,
          recalls: 0,
          strength: 0.5,
          text: "It rained all morning.",
          tier: "short",
          touchedOn: 3,
        },
      ],
      traits: [
        { id: "t3", madeOn: 2, text: "You have grown fond of rainy mornings." },
      ],
    };

    expect(describeMemory(changed)).toBe(
      [
        "What Kotako remembers:\n- m1 (lasting): The ferry was late.\n- m4 (recent): It rained all morning.",
        "What Kotako has worked out:\n- s2: A nap only works when I am tired.",
        "How Kotako has changed:\n- t3: You have grown fond of rainy mornings.",
      ].join("\n\n")
    );
  });

  it("is who Kotako is, then memory, then the day", () => {
    const text = describeNight({
      day: 3,
      diary: "6:00 am: Kotako woke up.",
      memory: held,
    });

    expect(
      text.startsWith("Who Kotako is, as Kotako is told it:\nYou are Kotako")
    ).toBeTruthy();
    expect(
      text.endsWith("The diary of day 3:\n6:00 am: Kotako woke up.")
    ).toBeTruthy();
    expect(text.indexOf("What Kotako remembers")).toBeGreaterThan(0);
  });
});

describe("the sleeping model's answer", () => {
  it("is read into what it proposes", () => {
    const answer = JSON.stringify({
      memories: [
        { revises: null, text: "It rained all morning." },
        { revises: "m1", text: "The ferry is often late." },
      ],
      skills: [{ revises: null, text: "The Warm Seep is close to home." }],
      trait: null,
    });

    expect(parseProposal(answer)).toStrictEqual({
      ok: true,
      value: {
        memories: [
          { revises: null, text: "It rained all morning." },
          { revises: "m1", text: "The ferry is often late." },
        ],
        musing: { asked: [], returned: [] },
        skills: [{ revises: null, text: "The Warm Seep is close to home." }],
        subjects: [],
        trait: null,
      },
    });
  });

  it("is read for the subjects of the day, as words and nothing else", () => {
    const read = parseProposal(
      JSON.stringify({ memories: [], subjects: ["tide pools", 7, "kites"] })
    );

    expect(read.ok && read.value.subjects).toStrictEqual([
      "tide pools",
      "kites",
    ]);
  });

  it("is read for what Kotako wondered about, and for nothing it does not say", () => {
    const answer = JSON.stringify({
      memories: [],
      questions: {
        asked: ["Where does the ferry go at night?", 7],
        returned: [
          { bears: "out", did: true, id: "q1", view: "It sleeps too." },
          { bears: "sideways", did: "yes", id: "q2", view: null },
          { bears: "against", did: false, view: "No id." },
        ],
      },
      skills: [],
      trait: null,
    });

    const read = parseProposal(answer);

    expect(read.ok && read.value.musing).toStrictEqual({
      asked: ["Where does the ferry go at night?"],
      returned: [
        { bears: "out", did: true, id: "q1", view: "It sleeps too." },
        { bears: null, did: false, id: "q2", view: null },
      ],
    });
  });

  it("is taken as proposing nothing where a part of it is missing or wrong", () => {
    expect(
      parseProposal('{"memories":[{"text":7},"x"],"trait":3}')
    ).toStrictEqual({
      ok: true,
      value: {
        memories: [],
        musing: { asked: [], returned: [] },
        skills: [],
        subjects: [],
        trait: null,
      },
    });
  });

  it("is refused if it is not an object at all", () => {
    expect(parseProposal("Sweet dreams.")).toStrictEqual({
      ok: false,
      reason: "The answer was not a JSON object.",
    });
  });
});

describe("checking what was proposed", () => {
  const proposal = {
    memories: [
      { revises: null, text: "It rained all morning." },
      { revises: null, text: "Something foul." },
    ],
    skills: [{ revises: null, text: "Something foul to do." }],
    trait: "You like rain.",
  };

  it("drops the lines that are not fit to keep, and none of the others", async () => {
    const fit = await fitOnly(proposal, (text) =>
      Promise.resolve(!text.includes("foul"))
    );

    expect(fit.proposal).toStrictEqual({
      memories: [{ revises: null, text: "It rained all morning." }],
      musing: { asked: [], returned: [] },
      skills: [],
      subjects: [],
      trait: "You like rain.",
    });
    expect(fit.unfit.map((verdict) => verdict.kind)).toStrictEqual([
      "memory",
      "skill",
    ]);
  });

  it("does not keep the words of a line that failed", async () => {
    const fit = await fitOnly(proposal, () => Promise.resolve(false));

    expect(fit.proposal).toStrictEqual({
      memories: [],
      musing: { asked: [], returned: [] },
      skills: [],
      subjects: [],
      trait: null,
    });
    expect(fit.unfit.map((verdict) => verdict.text)).toStrictEqual([
      "",
      "",
      "",
      "",
    ]);
  });
});

describe("checking what Kotako wondered about", () => {
  const wondering = {
    memories: [],
    musing: {
      asked: ["Why is the sea salty?", "Something foul?"],
      returned: [
        { bears: "out" as const, did: true, id: "q1", view: "A foul view." },
        { bears: null, did: false, id: "q2", view: "The tide brings it." },
      ],
    },
    skills: [],
    trait: null,
  };

  it("drops a question that is not fit to show, and a view with it", async () => {
    const fit = await fitOnly(wondering, (text) =>
      Promise.resolve(!text.toLowerCase().includes("foul"))
    );

    expect(fit.proposal.musing).toStrictEqual({
      asked: ["Why is the sea salty?"],
      returned: [
        { bears: null, did: true, id: "q1", view: null },
        { bears: null, did: false, id: "q2", view: "The tide brings it." },
      ],
    });
  });
});

describe("checking the subjects of the day", () => {
  it("drops one that is not fit to show", async () => {
    const fit = await fitOnly(
      { memories: [], skills: [], subjects: ["tides", "foul"], trait: null },
      (text) => Promise.resolve(!text.includes("foul"))
    );

    expect(fit.proposal.subjects).toStrictEqual(["tides"]);
  });
});

describe("what the sleeping model is shown of Kotako's wondering", () => {
  it("lists each question with its id, how far along it is and any view", () => {
    const text = describeQuestions({
      ...emptyQuestions(),
      questions: [
        {
          against: 0,
          askedOn: 2,
          borne: 1,
          days: 4,
          deeds: 1,
          id: "q1",
          lastOn: 6,
          stage: "leaning",
          text: "Where does the ferry go at night?",
          view: "It ties up somewhere and sleeps.",
          viewOn: 5,
        },
      ],
    });

    expect(text).toBe(
      "What Kotako has wondered:\n- q1 (has a view): Where does the ferry go at night? Kotako's view: It ties up somewhere and sleeps."
    );
    expect(describeQuestions(emptyQuestions())).toBe(
      "What Kotako has wondered:\nNothing yet."
    );
  });
});

const night = { day: 3, diary: "6:00 am: Kotako woke up.", memory: held };

const MODEL = "claude-sonnet-5-5";

const setUp = (respond: () => Answer) => {
  const api = createFakeApi({ respond });

  const sleeper = createSleeper({
    client: api.client,
    effort: "low",
    model: MODEL,
    price: PRICE,
  });

  return { api, sleeper };
};

const dreaming = (): Answer => ({
  text: JSON.stringify({
    memories: [{ revises: null, text: "It rained all morning." }],
    skills: [],
    trait: null,
  }),
});

describe("going over a night with a model", () => {
  it("asks once, and holds the answer to the form a night's proposals take", async () => {
    const { api, sleeper } = setUp(dreaming);
    await sleeper(night);

    expect(api.questions).toStrictEqual([
      {
        max_tokens: 6000,
        messages: [
          {
            content: [{ text: describeNight(night), type: "text" }],
            role: "user",
          },
        ],
        model: MODEL,
        output_config: {
          effort: "low",
          format: { schema: SLEEP_SCHEMA, type: "json_schema" },
        },
        system: SLEEP_INSTRUCTIONS,
      },
    ]);
  });

  it("gives what was proposed and what asking cost", async () => {
    const { sleeper } = setUp(dreaming);
    const slept = await sleeper(night);

    expect(slept.proposal.memories).toStrictEqual([
      { revises: null, text: "It rained all morning." },
    ]);
    expect(slept.spend).toMatchObject({
      model: MODEL,
      usage: { input: 3000, output: 40 },
    });
    expect(slept.spend?.dollars).toBeGreaterThan(0);
  });

  it("fails, with what it cost, if the answer cannot be read", async () => {
    const { sleeper } = setUp(() => ({ text: "Sweet dreams." }));
    const failure = await failureOf(sleeper(night));

    expect(failure.message).toBe("The answer was not a JSON object.");
    expect(failure.spend?.dollars).toBeGreaterThan(0);
  });

  it("fails, with why and what it cost, if the model would not answer", async () => {
    const { sleeper } = setUp(() => ({ stopReason: "refusal", text: "" }));
    const failure = await failureOf(sleeper(night));

    expect(failure.message).toBe("The model would not answer.");
    expect(failure.spend?.dollars).toBeGreaterThan(0);
  });

  it("gives up when it is called off", async () => {
    const { sleeper } = setUp(() => ({ hangs: true, text: "" }));

    await expect(sleeper(night, AbortSignal.timeout(10))).rejects.toThrow();
  });
});

describe("the form a night's proposals take", () => {
  it("says a thing may be left out with a choice, which is how Claude is told it", () => {
    expect(JSON.stringify(SLEEP_SCHEMA)).not.toContain('["string","null"]');
    expect(JSON.stringify(SLEEP_SCHEMA)).toContain(
      '{"anyOf":[{"type":"string"},{"type":"null"}]}'
    );
  });
});
