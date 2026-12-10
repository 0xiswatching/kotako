import { describe, expect, it } from "bun:test";

import {
  AT_EASE,
  CROSS_BELOW,
  FACES,
  FACE_NAMES,
  HAPPY_FROM,
  MOUTH_HALF,
  SHOWS_BELOW,
  drawFace,
  easeFace,
  faceFor,
  lipsAt,
} from "../../../src/client/scene/face.ts";
import type {
  Face,
  FaceName,
  Feeling,
  MouthDrawn,
  Showing,
} from "../../../src/client/scene/face.ts";
import type { ActivityKind } from "../../../src/world/activities.ts";
import type { NeedId } from "../../../src/world/needs.ts";

const IDLE: Showing = {
  feeling: AT_EASE,
  kind: "idle",
  sea: "calm",
  stance: "standing",
};

/** The face for one thing Kotako is doing, with nothing the matter. */
const doing = (kind: ActivityKind, seconds = 0): FaceName =>
  faceFor({ ...IDLE, kind }, seconds);

/** The face for how Kotako feels, with nothing to do. */
const feeling = (felt: Partial<Feeling>, more: Partial<Showing> = {}) =>
  faceFor({ ...IDLE, feeling: { ...AT_EASE, ...felt }, ...more }, 0);

/** A Kotako short of one thing, and of nothing else. */
const short = (...needs: NeedId[]): Partial<Feeling> => ({
  needs: {
    ...AT_EASE.needs,
    ...Object.fromEntries(needs.map((need) => [need, SHOWS_BELOW - 0.01])),
  },
});

describe("the faces Kotako has", () => {
  it("are a score of them, each unlike every other", () => {
    const told = new Set(FACE_NAMES.map((name) => JSON.stringify(FACES[name])));

    expect(FACE_NAMES).toHaveLength(20);
    expect(told.size).toBe(FACE_NAMES.length);
  });

  it("ease from one to another", () => {
    const half = easeFace(FACES.content, FACES.grumpy, 0.5);

    expect(easeFace(FACES.content, FACES.grumpy, 0)).toStrictEqual(
      FACES.content
    );
    expect(easeFace(FACES.content, FACES.grumpy, 1)).toBe(FACES.grumpy);
    expect(half.smile).toBeCloseTo(
      (FACES.content.smile + FACES.grumpy.smile) / 2,
      10
    );
    expect(half.flush).toBeCloseTo(FACES.grumpy.flush / 2, 10);
  });
});

describe("which face Kotako wears for what it is doing", () => {
  it("is asleep curled up, whatever else", () => {
    expect(
      faceFor({ ...IDLE, kind: "play", sea: "surge", stance: "curled" }, 3)
    ).toBe("asleep");
  });

  it("goes with the work in hand", () => {
    const faces = (
      [
        "eat",
        "greet",
        "soak",
        "listen",
        "posting",
        "making",
        "tinker",
        "thinking",
        "browsing",
        "inspecting",
        "wandering",
        "nap",
        "sleeping",
      ] as const
    ).map((kind) => doing(kind));

    expect(faces).toStrictEqual([
      "munching",
      "delighted",
      "blissful",
      "blissful",
      "focused",
      "focused",
      "focused",
      "focused",
      "focused",
      "curious",
      "curious",
      "sleepy",
      "sleepy",
    ]);
  });

  it("has another pass over it now and then, and go again", () => {
    expect(
      [5.9, 6, 8.1, 8.3, 13, 23].map((at) => doing("browsing", at))
    ).toStrictEqual([
      "focused",
      "surprised",
      "surprised",
      "focused",
      "happy",
      "surprised",
    ]);
    expect([doing("posting", 8), doing("posting", 12)]).toStrictEqual([
      "smug",
      "focused",
    ]);
    expect([doing("thinking", 9), doing("making", 11)]).toStrictEqual([
      "curious",
      "delighted",
    ]);
    expect([doing("inspecting", 5), doing("nap", 4)]).toStrictEqual([
      "surprised",
      "yawning",
    ]);
  });

  it("pulls the same faces playing with the visiting fish", () => {
    expect([0, 4, 7].map((at) => doing("with_fish", at))).toStrictEqual(
      [0, 4, 7].map((at) => doing("play", at))
    );
  });

  it("pulls faces at play, is pleased with itself, and then is giddy", () => {
    expect(
      [0, 3.9, 4, 6.9, 7, 9.9, 10].map((at) => doing("play", at))
    ).toStrictEqual([
      "silly",
      "silly",
      "delighted",
      "delighted",
      "dizzy",
      "dizzy",
      "silly",
    ]);
  });
});

describe("which face Kotako wears for how it feels", () => {
  it("is content with nothing the matter, and happy in good heart", () => {
    expect(feeling({})).toBe("content");
    expect(feeling({ mood: HAPPY_FROM })).toBe("happy");
    expect(feeling({ mood: HAPPY_FROM - 0.01 })).toBe("content");
  });

  it("is happy with its eyes on something it likes the look of", () => {
    expect([doing("watching"), doing("gaze"), doing("waiting")]).toStrictEqual([
      "happy",
      "happy",
      "content",
    ]);
  });

  it("is keen on its way somewhere", () => {
    expect(faceFor({ ...IDLE, kind: "walking", stance: "walking" }, 0)).toBe(
      "keen"
    );
  });

  it("shows what it is short of, the most pressing first", () => {
    expect(
      (["rest", "belly", "company", "comfort", "curiosity"] as const).map(
        (need) => feeling(short(need))
      )
    ).toStrictEqual(["sleepy", "hungry", "lonely", "worried", "bored"]);
    expect(feeling(short("curiosity", "company", "belly"))).toBe("hungry");
    expect(feeling({ needs: { ...AT_EASE.needs, belly: SHOWS_BELOW } })).toBe(
      "content"
    );
  });

  it("is cross in a low mood, but shows what it is short of first", () => {
    expect(feeling({ mood: CROSS_BELOW - 0.01 })).toBe("grumpy");
    expect(feeling({ mood: CROSS_BELOW })).toBe("content");
    expect(feeling({ ...short("company"), mood: -1 })).toBe("lonely");
  });

  it("is worried in a surge, unless it has settled out of the way", () => {
    expect(feeling({ mood: 1 }, { sea: "surge" })).toBe("worried");
    expect(feeling({}, { sea: "surge", stance: "sat" })).toBe("content");
    expect(feeling({}, { sea: "murky" })).toBe("content");
  });

  it("pulls a face for nobody now and then, with nothing the matter", () => {
    const faces = [0, 20.9, 21, 23.5, 23.7, 33, 36.1, 62].map((at) =>
      faceFor(IDLE, at)
    );

    expect(faces).toStrictEqual([
      "content",
      "content",
      "silly",
      "silly",
      "content",
      "smug",
      "content",
      "silly",
    ]);
  });

  it("is delighted for a moment when happy, and yawns when tired or bored", () => {
    const happy = { ...IDLE, feeling: { ...AT_EASE, mood: 1 } };
    const tired = { ...IDLE, feeling: { ...AT_EASE, ...short("rest") } };
    const bored = { ...IDLE, feeling: { ...AT_EASE, ...short("curiosity") } };

    expect([
      faceFor(happy, 7),
      faceFor(happy, 23),
      faceFor(happy, 12),
    ]).toStrictEqual(["delighted", "silly", "happy"]);
    expect([faceFor(tired, 4), faceFor(bored, 6)]).toStrictEqual([
      "yawning",
      "yawning",
    ]);
  });
});

/** A face like the plain one, but for what a test says. */
const facing = (more: Partial<Face>): Face => ({
  ...FACES.content,
  converge: 0,
  wander: 0,
  ...more,
});

const aside = (face: Face, seconds: number): number =>
  drawFace(face, seconds).eyes[0].inward;

describe("how a face is held at a moment", () => {
  it("is the same both sides with nothing to tell them apart", () => {
    const { eyes } = drawFace(facing({}), 3);

    expect(eyes[0]).toStrictEqual(eyes[1]);
    expect(eyes[0]).toMatchObject({
      cheer: 0,
      inward: 0,
      open: 1,
      pupil: 1,
      size: 1,
      slant: 0,
      upward: 0,
    });
  });

  it("shuts one eye into an arch to wink, and leaves the other as it was", () => {
    const [right, left] = drawFace(facing({ squint: 1 }), 0).eyes;
    const [, half] = drawFace(facing({ cheer: 0.8, squint: 0.5 }), 0).eyes;

    expect(left).toMatchObject({ cheer: 1, open: 0 });
    expect(right).toMatchObject({ cheer: 0, open: 1 });
    // A lower lid that is further up for some other reason stays there.
    expect(half).toMatchObject({ cheer: 0.8, open: 0.5 });
    expect(drawFace(facing({ open: 4 }), 0).eyes[0].open).toBe(1);
  });

  it("turns one eye in and the other out to look to one side", () => {
    const [right, left] = drawFace(facing({ look: 1 }), 0).eyes;
    const [nearer] = drawFace(facing({ converge: 0.5 }), 0).eyes;

    expect(right.inward).toBeGreaterThan(0);
    expect(left.inward).toBeCloseTo(-right.inward, 10);
    expect(nearer.inward).toBe(0.5);
  });

  it("has both eyes look the same way in every face it has", () => {
    for (const face of Object.values(FACES)) {
      for (const at of [0, 0.3, 1.7, 5.2]) {
        const [right, left] = drawFace({ ...face, converge: 0 }, at).eyes;

        expect(left.inward).toBeCloseTo(-right.inward, 10);
        expect(left.upward).toBe(right.upward);
      }
    }
  });

  it("tips its head for some faces, and sways it when its eyes are rolling", () => {
    const swaying = [0, 0.4, 0.9, 1.4].map(
      (at) => drawFace(FACES.dizzy, at).tilt
    );

    expect(drawFace(FACES.content, 3).tilt).toBe(0);
    expect(drawFace(FACES.silly, 3).tilt).toBe(FACES.silly.tilt);
    expect(drawFace(FACES.lonely, 3).tilt).toBeLessThan(0);
    expect(Math.max(...swaying)).toBeGreaterThan(0.1);
    expect(Math.min(...swaying)).toBeLessThan(-0.1);
  });

  it("looks slowly about, darts from side to side, and rolls its eyes", () => {
    const wandering = [0, 2, 4, 6].map((at) =>
      aside(facing({ wander: 1 }), at)
    );

    const darting = [0.1, 0.5, 0.9, 1.2].map((at) =>
      aside(facing({ dart: 1 }), at)
    );

    const [right, left] = drawFace(facing({ spin: 1 }), 0.2).eyes;

    expect(new Set(wandering).size).toBeGreaterThan(2);
    expect(new Set(darting.map((turn) => Math.sign(turn))).size).toBe(2);
    expect(new Set(darting.map((turn) => Math.abs(turn))).size).toBe(1);
    expect(left.upward).toBe(right.upward);
    expect(Math.hypot(right.inward, right.upward)).toBeCloseTo(0.8, 5);
  });

  it("never turns an eye further than all the way", () => {
    const [right, left] = drawFace(
      facing({ converge: 5, look: 3, up: -4 }),
      0
    ).eyes;

    expect([right.inward, left.inward, right.upward]).toStrictEqual([1, 1, -1]);
    expect(drawFace(facing({ cheer: 2 }), 0).eyes[0].cheer).toBe(1);
  });

  it("works its mouth on something to eat", () => {
    const gapes = [0, 0.1, 0.2, 0.3, 0.4].map(
      (at) => drawFace(facing({ chew: 1 }), at).mouth.gape
    );

    expect(Math.max(...gapes)).toBeGreaterThan(0.4);
    expect(Math.min(...gapes)).toBeLessThan(0.1);
    expect(drawFace(facing({ gape: 3, tongue: 2 }), 0).mouth).toMatchObject({
      gape: 1,
      tongue: 1,
    });
  });

  it("flushes cross and goes pale worried, and is its own colour else", () => {
    const [red, green, blue] = drawFace(FACES.grumpy, 0).tint;
    const pale = drawFace(FACES.worried, 0).tint;

    expect(drawFace(FACES.content, 0).tint).toStrictEqual([1, 1, 1]);
    expect(red).toBeGreaterThan(1);
    expect(green).toBeLessThan(1);
    expect(blue).toBeLessThan(green);
    // It is a pout and not a rage: the flush is slight.
    expect(green).toBeGreaterThan(0.9);
    expect(pale.every((part) => part > 1)).toBeTruthy();
    expect(drawFace(facing({ blush: 4 }), 0).blush).toBe(1);
  });
});

const MOUTH: MouthDrawn = {
  broad: 1,
  cat: 0,
  gape: 0,
  ripple: 0,
  smile: 0,
  smirk: 0,
  tongue: 0,
  wobble: 0,
};

describe("the line of the mouth", () => {
  it("runs from one corner to the other, as wide as it is broad", () => {
    expect(lipsAt(MOUTH, -1).across).toBe(-MOUTH_HALF);
    expect(lipsAt(MOUTH, 0).across).toBe(0);
    expect(lipsAt({ ...MOUTH, broad: 0.5 }, 1).across).toBe(MOUTH_HALF / 2);
  });

  it("is a level line when it is shut and straight, thinner at its corners", () => {
    const middle = lipsAt(MOUTH, 0);
    const corner = lipsAt(MOUTH, 1);

    expect(middle.upper).toBeCloseTo(-middle.lower, 10);
    expect(corner.upper).toBeCloseTo(-corner.lower, 10);
    expect(corner.upper).toBeLessThan(middle.upper);
    expect(corner.upper).toBeGreaterThan(0);
  });

  it("lifts its corners over its middle in a smile, and drops them in a frown", () => {
    const smile = { ...MOUTH, smile: 1 };
    const frown = { ...MOUTH, smile: -1 };

    expect(lipsAt(smile, 1).upper).toBeGreaterThan(lipsAt(smile, 0).upper);
    expect(lipsAt(smile, -1).upper).toBe(lipsAt(smile, 1).upper);
    expect(lipsAt(frown, 1).upper).toBeLessThan(lipsAt(frown, 0).lower);
  });

  it("opens downwards more than up, and not at all at its corners", () => {
    const open = { ...MOUTH, gape: 1 };
    const middle = lipsAt(open, 0);

    expect(-middle.lower).toBeGreaterThan(middle.upper * 2);
    expect(middle.upper).toBeGreaterThan(lipsAt(MOUTH, 0).upper);
    expect(lipsAt(open, 1)).toStrictEqual(lipsAt(MOUTH, 1));
  });

  it("lifts one corner over the other in a smirk", () => {
    const smirk = { ...MOUTH, smirk: 1 };

    expect(lipsAt(smirk, 1).upper).toBeGreaterThan(lipsAt(smirk, -1).upper);
    expect(lipsAt(smirk, 0)).toStrictEqual(lipsAt(MOUTH, 0));
  });

  it("is drawn up in its middle like a cat's, with a dip either side", () => {
    const cat = { ...MOUTH, cat: 1 };

    expect(lipsAt(cat, 0)).toStrictEqual(lipsAt(MOUTH, 0));
    expect(lipsAt(cat, 1).upper).toBeCloseTo(lipsAt(MOUTH, 1).upper, 10);
    expect(lipsAt(cat, 0.5).upper).toBeLessThan(lipsAt(MOUTH, 0.5).lower);
    expect(lipsAt(cat, -0.5).upper).toBeCloseTo(lipsAt(cat, 0.5).upper, 10);
  });

  it("is small: no wider than an eye, and open no further than half of one", () => {
    const open = lipsAt({ ...MOUTH, gape: 1 }, 0);

    expect(MOUTH_HALF).toBeLessThan(0.1);
    expect(open.upper - open.lower).toBeLessThan(0.08);
  });

  it("wavers along its length, and the waver moves along it", () => {
    const wavering = { ...MOUTH, wobble: 1 };
    const later = { ...wavering, ripple: 1.5 };

    const heights = [-0.7, -0.3, 0.1, 0.5, 0.9].map(
      (along) => lipsAt(wavering, along).upper - lipsAt(MOUTH, along).upper
    );

    expect(Math.max(...heights)).toBeGreaterThan(0.005);
    expect(Math.min(...heights)).toBeLessThan(-0.005);
    expect(lipsAt(later, 0.5).upper).not.toBeCloseTo(
      lipsAt(wavering, 0.5).upper,
      4
    );
  });
});
