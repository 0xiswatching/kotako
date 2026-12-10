import { describe, expect, it } from "bun:test";

import { Mesh, MeshLambertMaterial, Object3D, Vector3 } from "three";

import { FACES, MOUTH_HALF, drawFace } from "../../../src/client/scene/face.ts";
import type { Drawn, Face } from "../../../src/client/scene/face.ts";
import {
  EYE_AT,
  EYE_RADIUS,
  EYE_TURNED,
  LID_OVER,
  LID_SHUT_AT,
  LINE_FROM,
  createFeatures,
} from "../../../src/client/scene/features.ts";
import { cornersOf, openOf, spanAt } from "./eyes.ts";

/** Stands in for a part that is not there, so nothing is read off nothing. */
const MISSING = new Object3D();

/** The face built and held one way, on a head that it is put on. */
const held = (face: Face, shut = 1, seconds = 0) => {
  const skin = new MeshLambertMaterial({ vertexColors: true });
  const features = createFeatures(skin);
  const head = new Object3D();
  head.add(...features.parts);
  features.hold(drawFace(face, seconds), shut);
  head.updateMatrixWorld(true);

  return { features, head, skin };
};

/** Every part of a head with a name, in the order they were built. */
const named = (head: Object3D, name: string): Object3D[] => {
  const found: Object3D[] = [];

  head.traverse((part) => {
    if (part.name === name) {
      found.push(part);
    }
  });

  return found;
};

/** The one part of a head with a name, or the first of them. */
const one = (head: Object3D, name: string): Object3D =>
  named(head, name)[0] ?? MISSING;

/** A face like the plain one, but for what a test says, and holding still. */
const facing = (more: Partial<Face>): Face => ({
  ...FACES.content,
  converge: 0,
  wander: 0,
  ...more,
});

/** The corners of the mouth's strip: each end's, and the middle's two lips. */
const mouthOf = (head: Object3D) => {
  const mouth = one(head, "mouth");

  const corners =
    mouth instanceof Mesh ? mouth.geometry.getAttribute("position") : null;

  const at = (index: number): Vector3 =>
    corners ? new Vector3().fromBufferAttribute(corners, index) : new Vector3();

  const count = corners?.count ?? 0;

  return {
    count,
    first: at(0),
    last: at(count - 2),
    lower: at(count / 2),
    upper: at(count / 2 - 1),
  };
};

describe("the features of Kotako's face", () => {
  it("are two eyes, a mouth, a tongue and two cheeks", () => {
    const { features, head, skin } = held(FACES.content);
    const meshes: Mesh[] = [];

    head.traverse((part) => {
      if (part instanceof Mesh) {
        meshes.push(part);
      }
    });

    expect(features.parts.map((part) => part.name)).toStrictEqual([
      "eye",
      "eye",
      "mouth",
      "tongue",
      "cheek",
      "cheek",
    ]);
    // To each eye its pale and its dark, two lights in it, two lids, and
    // the line it is drawn as when it is shut.
    expect(meshes).toHaveLength(18);
    // Only the lids are skin.
    expect(meshes.filter((mesh) => mesh.material === skin)).toHaveLength(4);
  });

  it("has an eye either side of the front of the mantle, turned out", () => {
    const [right = MISSING, left = MISSING] = named(
      held(FACES.content).head,
      "eye"
    );

    expect(right.position.toArray()).toStrictEqual([
      EYE_AT[0],
      EYE_AT[1],
      -EYE_AT[2],
    ]);
    expect(left.position.z).toBe(EYE_AT[2]);
    expect(left.rotation.y).toBe(-EYE_TURNED);
    expect(right.rotation.y).toBe(EYE_TURNED);
  });
});

/** How far open the eye on Kotako's right is drawn. */
const lid = (face: Face, shut = 1): number =>
  openOf(one(held(face, shut).head, "lid"));

/** Where the edge of each upper lid is, towards Kotako's left and its right. */
const tilted = (face: Face) =>
  named(held(face).head, "lid").map((upper) => ({
    left: spanAt(upper, 0.5).from,
    right: spanAt(upper, -0.5).from,
  }));

/** How high the lower lid of an eye comes, in the middle and to one side. */
const lower = (face: Face) => {
  const under = one(held(face).head, "lower lid");

  return { middle: spanAt(under).to, side: spanAt(under, 0.7).to };
};

/** The line a shut eye is drawn as: whether it shows, and where it runs. */
const line = (face: Face, shut = 1) => {
  const drawn = one(held(face, shut).head, "line");
  const middle = spanAt(drawn);
  const side = spanAt(drawn, 0.7);

  return {
    middle: (middle.from + middle.to) / 2,
    shows: drawn.visible,
    side: (side.from + side.to) / 2,
    thick: middle.to - middle.from,
  };
};

const gazes = (face: Face) =>
  named(held(face).head, "gaze").map(({ position }) => ({
    across: position.z,
    out: position.x,
    up: position.y,
  }));

const dark = (size: number): Vector3 =>
  one(held(facing({ pupil: size })).head, "dark").scale;

const eye = (face: Face): number => one(held(face).head, "eye").scale.x;

const tongue = (face: Face): Object3D => one(held(face).head, "tongue");

const cheeks = (face: Face): Object3D[] => named(held(face).head, "cheek");

describe("how the eyes are held", () => {
  it("are set flat into the skin, and not standing out of it", () => {
    const { head } = held(FACES.surprised);
    const { scale } = one(head, "dark");

    const proud = cornersOf(one(held(FACES.asleep).head, "lid")).map(
      (corner) => corner.x
    );

    // The dark of an eye is most of it, and far shallower than it is tall.
    expect(scale.y).toBeGreaterThan(EYE_RADIUS * 0.75);
    expect(scale.x).toBeLessThan(scale.y / 2);
    // And a lid that is shut over it is no ball either.
    expect(Math.max(...proud)).toBeLessThan(EYE_RADIUS * 0.7);
    expect(Math.min(...proud)).toBeGreaterThanOrEqual(0);
  });

  it("has the upper lid off the eye when it is open, and down over it when shut", () => {
    expect(lid(facing({ open: 1 }))).toBeCloseTo(1, 10);
    expect(lid(facing({ open: 0 }))).toBeCloseTo(0, 10);
    expect(lid(facing({ open: 1 }), 0)).toBeCloseTo(0, 10);
    expect(lid(facing({ open: 0.5 }))).toBeCloseTo(0.5, 10);
    expect(lid(facing({ open: 9 }))).toBeCloseTo(1, 10);
  });

  it("tilts the two upper lids opposite ways, and only a little", () => {
    const [right, left] = tilted(facing({ open: 0.6, slant: 1 }));
    const [sad] = tilted(facing({ open: 0.6, slant: -1 }));
    const [level] = tilted(facing({ open: 0.6 }));

    // Cross, each lid is lower towards the middle of the face.
    expect(right?.left).toBeLessThan(right?.right ?? 0);
    expect(left?.right).toBeLessThan(left?.left ?? 0);
    expect(left?.right).toBeCloseTo(right?.left ?? 0, 10);
    expect(sad?.left).toBeGreaterThan(sad?.right ?? 0);
    expect(level?.left).toBeCloseTo(level?.right ?? 0, 10);
    expect((right?.right ?? 0) - (right?.left ?? 0)).toBeLessThan(0.25);
  });

  it("brings the lower lids up with cheer, into an arch", () => {
    const up = lower(facing({ cheer: 1 }));
    const half = lower(facing({ cheer: 0.5 }));
    const down = lower(facing({}));

    expect(up.middle).toBeCloseTo(-LID_SHUT_AT, 5);
    expect(up.middle).toBeGreaterThan(up.side);
    expect(half.middle).toBeGreaterThan(down.middle);
    expect(half.middle).toBeLessThan(up.middle);
    expect(down.middle).toBeCloseTo(-LID_OVER, 5);
  });

  it("draws a shut eye as a soft line that hangs in its middle", () => {
    const shut = line(facing({ open: 0 }));
    const nearly = line(facing({ open: LINE_FROM / 2 }));

    expect(line(facing({})).shows).toBeFalsy();
    expect(line(facing({ open: LINE_FROM })).shows).toBeFalsy();
    expect(shut.shows).toBeTruthy();
    expect(shut.middle).toBeCloseTo(LID_SHUT_AT, 5);
    expect(shut.side).toBeGreaterThan(shut.middle);
    expect(nearly.thick).toBeCloseTo(shut.thick / 2, 5);
    expect(shut.thick).toBeLessThan(0.3);
    // A blink shuts an open eye the same way.
    expect(line(facing({}), 0)).toStrictEqual(shut);
    // The lower lid comes up to the line, so no eye shows under it.
    expect(lower(facing({ open: 0 })).middle).toBeCloseTo(LID_SHUT_AT, 5);
  });

  it("draws an eye shut from below as an arch", () => {
    const arch = line(facing({ cheer: 1, open: 0 }));

    expect(arch.shows).toBeTruthy();
    expect(arch.middle).toBeCloseTo(-LID_SHUT_AT, 5);
    expect(arch.side).toBeLessThan(arch.middle);
  });

  it("moves the darks of both eyes the same way to look to one side, and up", () => {
    const [right, left] = gazes(facing({ look: 1, pupil: 0.8, up: 0.5 }));
    const [nearer, other] = gazes(facing({ converge: 1, pupil: 0.8 }));

    // The eyes are turned out from each other, so the same way across the
    // face is the same way across each of them.
    expect(right?.across).toBeGreaterThan(0.01);
    expect(left?.across).toBeCloseTo(right?.across ?? 0, 10);
    expect(left?.up).toBeGreaterThan(0);
    expect(right?.up).toBe(left?.up);
    expect(right?.out).toBe(0);
    // Turned in to something close, they come towards each other.
    expect(nearer?.across).toBeGreaterThan(0);
    expect(other?.across).toBeCloseTo(-(nearer?.across ?? 0), 10);
    expect(
      gazes(facing({})).map((gaze) => Math.abs(gaze.across))
    ).toStrictEqual([0, 0]);
  });

  it("fills most of the eye with the dark of it, bigger and smaller", () => {
    const usual = dark(1);

    expect(usual.y).toBeGreaterThan(EYE_RADIUS * 0.85);
    expect(usual.y).toBeLessThan(EYE_RADIUS);
    expect(dark(1.05).y).toBeGreaterThan(usual.y);
    expect(dark(0.8).y).toBeLessThan(usual.y);
    // A smaller dark is a shallower one.
    expect(dark(0.8).x).toBeLessThan(usual.x);
    expect(dark(9).y).toBe(EYE_RADIUS);
    expect(dark(0.01).y).toBeCloseTo(EYE_RADIUS * 0.2, 10);
  });

  it("makes the whole eye bigger when it is wide", () => {
    expect(eye(facing({}))).toBe(1);
    expect(eye(facing({ wide: 0.2 }))).toBe(1.2);
  });
});

describe("how the mouth is held", () => {
  it("is a strip from one corner to the other, on the front of the mantle", () => {
    const mouth = mouthOf(held(facing({ broad: 1, smile: 0 })).head);

    expect(mouth.count).toBe(26);
    expect(mouth.first.z).toBeCloseTo(-MOUTH_HALF, 5);
    expect(mouth.last.z).toBeCloseTo(MOUTH_HALF, 5);
    expect(mouth.upper.z).toBeCloseTo(0, 10);
    // The mantle is round, so the corners are further back than the middle.
    expect(mouth.first.x).toBeLessThan(mouth.upper.x - 0.01);
    expect(mouth.first.x).toBeCloseTo(mouth.last.x, 5);
  });

  it("smiles, frowns and opens", () => {
    const smile = mouthOf(held(facing({ cat: 0, smile: 1 })).head);
    const frown = mouthOf(held(facing({ cat: 0, smile: -1 })).head);
    const shut = mouthOf(held(facing({ cat: 0, smile: 0 })).head);
    const open = mouthOf(held(facing({ cat: 0, gape: 1, smile: 0 })).head);

    expect(smile.first.y).toBeGreaterThan(smile.upper.y);
    expect(frown.first.y).toBeLessThan(frown.lower.y);
    expect(shut.upper.y - shut.lower.y).toBeLessThan(0.02);
    // It opens, but never to a great dark hole.
    expect(open.upper.y - open.lower.y).toBeGreaterThan(0.05);
    expect(open.upper.y - open.lower.y).toBeLessThan(0.08);
    // A lip that is lower on the face is further back on it.
    expect(open.lower.x).toBeLessThan(open.upper.x);
  });

  it("puts its tongue out only when it means to, and to the side of a smirk", () => {
    const out = tongue(facing({ tongue: 1 }));
    const tip = tongue(facing({ tongue: 0.4 }));

    expect(tongue(facing({})).visible).toBeFalsy();
    expect(out.visible).toBeTruthy();
    expect(tip.visible).toBeTruthy();
    expect(out.scale.y).toBeGreaterThan(tip.scale.y);
    expect(out.position.y).toBeLessThan(tip.position.y);
    expect(out.position.z).toBeCloseTo(0, 10);
    expect(tongue(facing({ smirk: 1, tongue: 1 })).position.z).toBeGreaterThan(
      0.01
    );
    expect(
      tongue(facing({ broad: 0.01, smirk: -1, tongue: 1 })).position.z
    ).toBeLessThan(0);
  });
});

describe("how the cheeks are held", () => {
  it("go pink with a blush, more for more, and not at all without one", () => {
    const [none = MISSING] = cheeks(facing({ blush: 0 }));
    const [some = MISSING, other = MISSING] = cheeks(facing({ blush: 0.3 }));
    const [most = MISSING] = cheeks(facing({ blush: 1 }));

    expect(none.visible).toBeFalsy();
    expect([some.visible, other.visible, most.visible]).toStrictEqual([
      true,
      true,
      true,
    ]);
    expect(most.scale.z).toBeGreaterThan(EYE_RADIUS / 2);
    expect(some.scale.z).toBeGreaterThan(most.scale.z / 2);
    expect(some.scale.z).toBeLessThan(most.scale.z);
    // Wider than it is high, and lying flat.
    expect(most.scale.y).toBeLessThan(most.scale.z);
    expect(most.scale.x).toBeLessThan(most.scale.y / 2);
    expect(some.position.z).toBe(-other.position.z);
  });

  it("holds whatever face it is handed, one after another", () => {
    const { features, head } = held(FACES.silly);
    const drawn: Drawn = drawFace(FACES.asleep, 0);
    features.hold(drawn, 0);

    expect(one(head, "tongue").visible).toBeFalsy();
    expect(openOf(one(head, "lid"))).toBeCloseTo(0, 10);
    expect(one(head, "line").visible).toBeTruthy();
  });
});
