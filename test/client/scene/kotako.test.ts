import { describe, expect, it } from "bun:test";

import { Box3, Mesh, MeshLambertMaterial, Object3D } from "three";

import { AT_EASE, FACES } from "../../../src/client/scene/face.ts";
import {
  ARMS,
  KOTAKO_SIZE,
  createKotako,
  strokeAt,
} from "../../../src/client/scene/kotako.ts";
import type { Kotako } from "../../../src/client/scene/kotako.ts";
import type { Stance } from "../../../src/client/scene/stance.ts";
import type { ActivityKind } from "../../../src/world/activities.ts";
import { openOf } from "./eyes.ts";

/** How long a frame lasts, in seconds. */
const FRAME = 1 / 60;

/** A minute and a little more, looked at about five times a second. */
const MINUTE = Array.from({ length: 300 }, (_, step) => step * 0.21);

/** Stands in for a part that is not there, so nothing is read off nothing. */
const MISSING = new Object3D();

/** One arm as it is held: how it is turned out, and the bend at each joint. */
interface ArmHeld {
  round: number;
  /** How far each joint bends up or down, from the body outwards. */
  pitch: number[];
  /** How far each joint curls round. */
  curl: number[];
}

/** How Kotako is holding itself, read off the parts Kotako is made of. */
interface Held {
  /** How far the body is off its resting height, and its roll and lean. */
  lift: number;
  roll: number;
  lean: number;
  /** The mantle: tipped to one side, turned, and front up. */
  headTilt: number;
  headYaw: number;
  headPitch: number;
  /** How tall and how wide the mantle is, beside how it was built. */
  tall: number;
  wide: number;
  /** How open the eyes are, from a sliver to 1. */
  eyes: number;
  arms: ArmHeld[];
}

/** Each length of an arm, from where it joins the body out to its tip. */
const lengthsOf = (root: Object3D): Object3D[] => {
  const lengths: Object3D[] = [];
  let [next] = root.children;

  while (next) {
    lengths.push(next);
    // A length holds its own skin and then the length beyond it.
    [, next] = next.children;
  }

  return lengths;
};

const heldBy = ({ group }: Kotako): Held => {
  const [frame = MISSING] = group.children;
  const [head = MISSING, ...roots] = frame.children;
  const lid = head.getObjectByName("lid") ?? MISSING;

  return {
    arms: roots.map((root) => {
      const lengths = lengthsOf(root);

      return {
        curl: lengths.map((length) => length.rotation.y),
        pitch: lengths.map((length) => length.rotation.z),
        round: root.rotation.y,
      };
    }),
    eyes: openOf(lid),
    headPitch: head.rotation.z,
    headTilt: head.rotation.x,
    headYaw: head.rotation.y,
    lean: frame.rotation.z,
    lift: frame.position.y,
    roll: frame.rotation.x,
    tall: head.scale.y,
    wide: head.scale.x,
  };
};

/**
 * How Kotako holds itself doing one thing, at each of a row of moments. No
 * time passes between them, so each is where Kotako would settle.
 */
const through = (
  kind: ActivityKind,
  stance: Stance,
  moments: readonly number[]
): Held[] => {
  const kotako = createKotako();

  return moments.map((seconds) => {
    kotako.update({ kind, slope: 0, stance }, seconds, 0);

    return heldBy(kotako);
  });
};

/** How Kotako holds itself doing one thing at one moment, settled into it. */
const holding = (
  kind: ActivityKind,
  stance: Stance,
  seconds: number,
  slope = 0
): Held => {
  const kotako = createKotako();
  kotako.update({ kind, slope, stance }, seconds, 0);

  return heldBy(kotako);
};

const least = (values: readonly number[]): number => Math.min(...values);
const most = (values: readonly number[]): number => Math.max(...values);

/** How far the first joint of an arm is bent: down is below nothing. */
const shoulder = (held: Held, arm: number): number =>
  held.arms[arm]?.pitch[0] ?? Number.NaN;

/** How far an arm is curled round in all, whichever way it curls. */
const curled = (held: Held, arm: number): number =>
  Math.abs((held.arms[arm]?.curl ?? []).reduce((sum, curl) => sum + curl, 0));

/** Every mesh Kotako is drawn with. */
const meshesOf = ({ group }: Kotako): Mesh[] => {
  const meshes: Mesh[] = [];

  group.traverse((part) => {
    if (part instanceof Mesh) {
      meshes.push(part);
    }
  });

  return meshes;
};

describe("Kotako as it is built", () => {
  it("rests on the sea floor at its own middle, as wide one way as the other", () => {
    const kotako = createKotako();
    kotako.group.updateMatrixWorld(true);
    const room = new Box3().setFromObject(kotako.group, true);

    expect(Math.abs(room.min.y)).toBeLessThan(0.12);
    expect(room.max.z).toBeCloseTo(-room.min.z, 1);
    expect(room.max.x).toBeCloseTo(-room.min.x, 0);
  });

  it("is drawn a little smaller than it is built, and under two metres across its arms", () => {
    const kotako = createKotako();
    kotako.group.updateMatrixWorld(true);
    const room = new Box3().setFromObject(kotako.group, true);

    expect(kotako.group.scale.toArray()).toStrictEqual([
      KOTAKO_SIZE,
      KOTAKO_SIZE,
      KOTAKO_SIZE,
    ]);
    expect(room.max.z - room.min.z).toBeGreaterThan(1);
    expect(room.max.z - room.min.z).toBeLessThan(2);
    // The mantle stands well clear of the arms it rides on.
    expect(room.max.y).toBeGreaterThan(0.7);
  });

  it("has eight arms, each of five lengths, and none of them straight ahead", () => {
    const { arms } = heldBy(createKotako());

    expect(ARMS).toBe(8);
    expect(arms).toHaveLength(ARMS);
    expect(arms.map((arm) => arm.pitch.length)).toStrictEqual(
      Array.from({ length: ARMS }, () => 5)
    );
    expect(
      least(arms.map((arm) => Math.abs(Math.sin(arm.round))))
    ).toBeGreaterThan(0.3);
  });

  it("wears whatever its skin is dressed in, from its mantle to its arms' tips", () => {
    const given: MeshLambertMaterial[] = [];
    const dressed = new MeshLambertMaterial({ vertexColors: true });

    const kotako = createKotako((skin) => {
      given.push(skin);

      return dressed;
    });

    const meshes = meshesOf(kotako);

    // The mantle, five lengths to each of eight arms, two lids to each eye,
    // and the phone's case and its stand. The rest of the face is not skin,
    // and nor is the phone's screen.
    expect(meshes.filter((mesh) => mesh.material === dressed)).toHaveLength(47);
    expect(meshes).toHaveLength(62);
    expect(given).toHaveLength(3);
    expect(given.every((material) => material.vertexColors)).toBeTruthy();
  });
});

/** The phone, which is the last thing Kotako is built with. */
const phoneOf = ({ group }: Kotako): Object3D =>
  group.children.at(-1) ?? MISSING;

/** Where the middle of the phone's screen is, and how big the phone is drawn. */
const phoneAt = (kotako: Kotako) => {
  const phone = phoneOf(kotako);

  return {
    ahead: phone.position.x,
    size: phone.scale.x,
    up: phone.position.y,
    visible: phone.visible,
  };
};

/** How brightly a mesh glows by itself, in green, which the screen's light is. */
const glow = (mesh: Mesh | undefined): number =>
  mesh?.material instanceof MeshLambertMaterial
    ? mesh.material.emissiveIntensity * mesh.material.emissive.g
    : Number.NaN;

describe("the phone Kotako writes on", () => {
  it("is put away while Kotako does anything else", () => {
    for (const kind of ["idle", "browsing", "eat", "thinking"] as const) {
      const kotako = createKotako();
      kotako.update({ kind, slope: 0, stance: "standing" }, 3, 0);

      expect(phoneAt(kotako).visible).toBeFalsy();
    }
  });

  it("is out on the ground ahead of Kotako while Kotako writes, past the reach of its arms", () => {
    const kotako = createKotako();
    kotako.update({ kind: "posting", slope: 0, stance: "standing" }, 3, 0);
    kotako.group.updateMatrixWorld(true);
    const room = new Box3().setFromObject(phoneOf(kotako), true);

    expect(phoneAt(kotako)).toStrictEqual({
      ahead: 0.82,
      size: 1,
      up: 0,
      visible: true,
    });
    // It rests on the ground, propped up: its near end down, its far end up.
    expect(Math.abs(room.min.y)).toBeLessThan(0.01);
    expect(room.max.y).toBeGreaterThan(0.08 * KOTAKO_SIZE);
    expect(room.max.y).toBeLessThan(0.2 * KOTAKO_SIZE);
    expect(room.min.x).toBeGreaterThan(0.6);
  });

  it("has a screen that is lit, on a case and a stand that take the light as Kotako does", () => {
    const [handset, screen, stand] = meshesOf(createKotako()).slice(-3);

    expect(glow(screen)).toBeGreaterThan(0.3);
    expect(glow(handset)).toBe(0);
    expect(glow(stand)).toBe(0);
    expect([handset?.castShadow, stand?.castShadow]).toStrictEqual([
      true,
      true,
    ]);
  });

  it("comes out and goes away over a moment, and not all at once", () => {
    const kotako = createKotako();
    const look = { slope: 0, stance: "standing" } as const;
    kotako.update({ ...look, kind: "posting" }, 0, FRAME);
    const coming = phoneAt(kotako).size;
    kotako.update({ ...look, kind: "posting" }, 1, 2);
    const out = phoneAt(kotako);
    kotako.update({ ...look, kind: "idle" }, 1, FRAME);
    const going = phoneAt(kotako);
    kotako.update({ ...look, kind: "idle" }, 3, 2);

    expect(coming).toBeGreaterThan(0);
    expect(coming).toBeLessThan(0.5);
    expect(out.size).toBeCloseTo(1, 3);
    expect(going.size).toBeLessThan(out.size);
    expect([going.visible, phoneAt(kotako).visible]).toStrictEqual([
      true,
      false,
    ]);
  });

  it("lies on the ground however steeply it climbs ahead", () => {
    const kotako = createKotako();
    kotako.update({ kind: "posting", slope: 0.2, stance: "standing" }, 3, 0);
    const up = phoneAt(kotako);
    kotako.update({ kind: "posting", slope: -0.2, stance: "standing" }, 3, 0);
    const down = phoneAt(kotako);

    // Ahead of Kotako the ground is higher by its slope, and so is the phone.
    expect(up.up / up.ahead).toBeCloseTo(0.2, 5);
    expect(down.up / down.ahead).toBeCloseTo(-0.2, 5);
    expect(phoneOf(kotako).rotation.z).toBeCloseTo(Math.atan(-0.2), 5);
  });
});

describe("how Kotako holds itself awake", () => {
  it("has its eyes open when the clock begins, and blinks now and then", () => {
    const eyes = through("idle", "standing", [
      0,
      ...Array.from({ length: 600 }, (_, step) => step * 0.03),
    ]).map((held) => held.eyes);

    expect(eyes[0]).toBe(1);
    expect(most(eyes)).toBe(1);
    expect(least(eyes)).toBeLessThan(0.2);
    expect(eyes.filter((open) => open === 1).length).toBeGreaterThan(540);
  });

  it("rests level with nothing to do, its arms spread, and looks about", () => {
    const idle = through("idle", "standing", MINUTE);

    expect(most(idle.map((held) => Math.abs(held.lift)))).toBe(0);
    expect(most(idle.map((held) => held.headYaw))).toBeGreaterThan(0.2);
    expect(least(idle.map((held) => held.headYaw))).toBeLessThan(-0.2);
    // Every arm comes down from the body to the sand, and is never quite still.
    expect(most(idle.map((held) => shoulder(held, 3)))).toBeLessThan(-0.7);
    expect(new Set(idle.map((held) => shoulder(held, 3))).size).toBeGreaterThan(
      50
    );
  });

  it("bends over what it eats and passes it in with its front arms", () => {
    const eating = through("eat", "standing", MINUTE);

    expect(most(eating.map((held) => held.headPitch))).toBeLessThan(-0.15);
    // Only the two arms at the front are lifted to it.
    expect(most(eating.map((held) => shoulder(held, 0)))).toBeGreaterThan(
      most(eating.map((held) => shoulder(held, 3))) + 0.3
    );
    expect(
      shoulder(eating[7] ?? heldBy(createKotako()), ARMS - 1)
    ).toBeGreaterThan(shoulder(eating[7] ?? heldBy(createKotako()), 4));
  });

  it("sinks and spreads to soak, and breathes the warm water in", () => {
    const soaking = through("soak", "standing", MINUTE);
    const idle = through("idle", "standing", MINUTE);

    expect(most(soaking.map((held) => held.lift))).toBeLessThan(0);
    expect(most(soaking.map((held) => held.tall))).toBeLessThan(1);
    expect(least(soaking.map((held) => held.wide))).toBeGreaterThan(1);
    expect(
      most(soaking.map((held) => held.wide)) -
        least(soaking.map((held) => held.wide))
    ).toBeGreaterThan(
      most(idle.map((held) => held.wide)) - least(idle.map((held) => held.wide))
    );
  });

  it("holds its front arms to what it is making, and looks from side to side of it", () => {
    for (const kind of ["tinker", "making"] as const) {
      const making = through(kind, "standing", MINUTE);

      expect(least(making.map((held) => shoulder(held, 0)))).toBeGreaterThan(
        -0.56
      );
      expect(most(making.map((held) => held.headYaw))).toBeGreaterThan(0.1);
      expect(least(making.map((held) => held.headYaw))).toBeLessThan(-0.1);
    }
  });

  it("cocks its mantle to listen, and bobs to what it hears", () => {
    const listening = through("listen", "standing", MINUTE);

    expect(most(listening.map((held) => held.headTilt))).toBeGreaterThan(0.1);
    expect(least(listening.map((held) => held.headTilt))).toBeLessThan(-0.1);
    expect(most(listening.map((held) => held.lift))).toBeGreaterThan(0.008);
    expect(least(listening.map((held) => held.lift))).toBeGreaterThanOrEqual(0);
  });

  it("holds itself up to the screen, and tilts only now and then", () => {
    const browsing = through("browsing", "standing", MINUTE);

    expect(least(browsing.map((held) => held.headPitch))).toBeGreaterThan(0);
    expect(most(browsing.map((held) => held.headTilt))).toBeGreaterThan(0.15);
    expect(
      browsing.filter((held) => held.headTilt === 0).length
    ).toBeGreaterThan(100);
  });

  it("bows to the phone, and prods at it with an arm every so often", () => {
    const posting = through(
      "posting",
      "standing",
      Array.from({ length: 200 }, (_, step) => step * 0.05)
    );

    const reach = posting.map((held) => shoulder(held, 0));

    expect(most(posting.map((held) => held.headPitch))).toBeLessThan(-0.2);
    expect(most(reach) - least(reach)).toBeGreaterThan(0.15);
  });

  it("looks about and feels ahead on a wander, as it does looking a thing over", () => {
    for (const kind of ["wandering", "inspecting"] as const) {
      const looking = through(kind, "standing", MINUTE);

      expect(most(looking.map((held) => held.headPitch))).toBeLessThan(0);
      expect(most(looking.map((held) => held.headYaw))).toBeGreaterThan(0.4);
      expect(least(looking.map((held) => held.headYaw))).toBeLessThan(-0.4);
      expect(least(looking.map((held) => shoulder(held, 0)))).toBeGreaterThan(
        least(looking.map((held) => shoulder(held, 3)))
      );
    }
  });

  it("tips its mantle back to gaze out, and looks from side to side", () => {
    const gazing = through("gaze", "standing", MINUTE);

    expect(least(gazing.map((held) => held.headPitch))).toBeGreaterThan(0.1);
    expect(most(gazing.map((held) => held.headYaw))).toBeGreaterThan(0.2);
    expect(least(gazing.map((held) => held.headYaw))).toBeLessThan(-0.2);
  });

  it("throws one arm up to greet what goes by, and waves it", () => {
    const greeting = through("greet", "standing", MINUTE);
    const waving = greeting.map((held) => held.arms[0]?.round ?? 0);

    // One arm is up and the one beside it is not.
    expect(least(greeting.map((held) => shoulder(held, 0)))).toBeGreaterThan(
      most(greeting.map((held) => shoulder(held, 1))) + 0.5
    );
    expect(most(waving) - least(waving)).toBeGreaterThan(0.5);
    expect(most(greeting.map((held) => held.lift))).toBeGreaterThan(0.02);
  });

  it("comes up off the sand to play, and rocks as it goes", () => {
    const playing = through("play", "standing", MINUTE);

    expect(least(playing.map((held) => held.lift))).toBeGreaterThan(0);
    expect(most(playing.map((held) => held.lift))).toBeGreaterThan(0.12);
    expect(most(playing.map((held) => held.roll))).toBeGreaterThan(0.04);
    expect(least(playing.map((held) => held.roll))).toBeLessThan(-0.04);
  });

  it("plays with the visiting fish as it plays in the light", () => {
    expect(through("with_fish", "standing", MINUTE)).toStrictEqual(
      through("play", "standing", MINUTE)
    );
  });

  it("leans into a climb and back on the way down, and only so far", () => {
    expect(holding("idle", "standing", 1, 0.2).lean).toBeCloseTo(
      Math.atan(0.2),
      5
    );
    expect(holding("idle", "standing", 1, -0.2).lean).toBeCloseTo(
      -Math.atan(0.2),
      5
    );
    expect(holding("idle", "standing", 1, 5).lean).toBeCloseTo(
      Math.atan(0.32),
      5
    );
  });
});

describe("how Kotako settles", () => {
  const SETTLED = ["watching", "thinking", "waiting"] as const;

  it("draws its arms half in and comes down a little to watch, to think and to wait", () => {
    const idle = holding("idle", "standing", 3);

    for (const kind of SETTLED) {
      const settled = holding(kind, "standing", 3);

      expect(settled.lift).toBeLessThan(0);
      expect(settled.tall).toBeLessThan(idle.tall);
      expect(curled(settled, 2)).toBeGreaterThan(curled(idle, 2) + 0.5);
    }
  });

  it("follows the animals with its eyes, and bows a little to think", () => {
    const watching = through("watching", "standing", MINUTE);
    const thinking = through("thinking", "standing", MINUTE);
    const waiting = through("waiting", "standing", MINUTE);

    expect(most(watching.map((held) => held.headYaw))).toBeGreaterThan(0.2);
    expect(least(watching.map((held) => held.headYaw))).toBeLessThan(-0.2);
    expect(most(thinking.map((held) => held.headPitch))).toBeLessThan(-0.05);
    expect(most(waiting.map((held) => held.headYaw))).toBeGreaterThan(0.2);
  });

  it("does under cover what it would do in the open, settled to it", () => {
    const open = holding("listen", "standing", 2.3);
    const covered = holding("listen", "sat", 2.3);

    expect(covered.headTilt).toBeCloseTo(open.headTilt, 5);
    expect(covered.lift).toBeLessThan(open.lift);
    expect(curled(covered, 2)).toBeGreaterThan(curled(open, 2));
  });

  it("is settled no lower for being told to settle to what is done settled", () => {
    expect(holding("waiting", "sat", 2).lift).toBe(
      holding("waiting", "standing", 2).lift
    );
  });
});

/** How far the mantle swells and sinks over a row of moments. */
const swell = (helds: readonly Held[]): number =>
  most(helds.map((held) => held.wide)) - least(helds.map((held) => held.wide));

describe("how Kotako sleeps", () => {
  it("sinks down with its arms wrapped about it and its eyes shut", () => {
    const asleep = holding("sleeping", "curled", 5);
    const idle = holding("idle", "standing", 5);

    expect(asleep.eyes).toBeLessThan(0.1);
    expect(asleep.lift).toBeLessThan(-0.05);
    expect(asleep.tall).toBeLessThan(0.9);

    for (let arm = 0; arm < ARMS; arm += 1) {
      expect(curled(asleep, arm)).toBeGreaterThan(curled(idle, arm) + 1.5);
    }
  });

  it("neither blinks nor looks about in its sleep", () => {
    const asleep = through("sleeping", "curled", MINUTE);

    expect(new Set(asleep.map((held) => held.eyes)).size).toBe(1);
    expect(new Set(asleep.map((held) => held.headYaw)).size).toBe(1);
  });

  it("breathes in and out, and more deeply asleep than awake", () => {
    expect(swell(through("sleeping", "curled", MINUTE))).toBeGreaterThan(
      swell(through("idle", "standing", MINUTE))
    );
  });

  it("lies level on a slope it would lean into awake", () => {
    expect(holding("sleeping", "curled", 1, 0.2).lean).toBeCloseTo(0, 5);
  });
});

describe("how Kotako crawls", () => {
  const STRIDE = Array.from({ length: 240 }, (_, step) => step / 60);

  it("reaches with each arm in its own time, and no two together", () => {
    const crawling = through("walking", "walking", STRIDE);

    const furthest = Array.from({ length: ARMS }, (_, arm) => {
      const rounds = crawling.map(
        (held) =>
          (held.arms[arm]?.round ?? 0) - (crawling[0]?.arms[arm]?.round ?? 0)
      );

      return rounds.indexOf(most(rounds));
    });

    expect(new Set(furthest).size).toBeGreaterThan(4);
  });

  it("rides a little higher than it rests, with its mantle carried forward", () => {
    const crawling = through("walking", "walking", STRIDE);

    expect(least(crawling.map((held) => held.lift))).toBeGreaterThan(0);
    expect(most(crawling.map((held) => held.headPitch))).toBeLessThan(0);
    expect(most(crawling.map((held) => held.roll))).toBeGreaterThan(0.02);
    expect(least(crawling.map((held) => held.roll))).toBeLessThan(-0.02);
  });

  it("gets into its stride over a few moments, and out of it again", () => {
    const kotako = createKotako();
    const swings: number[] = [];

    const swung = (): number => {
      const still = heldBy(createKotako()).arms[2]?.round ?? 0;

      return Math.abs((heldBy(kotako).arms[2]?.round ?? 0) - still);
    };

    for (let step = 0; step < 240; step += 1) {
      kotako.update(
        { kind: "walking", slope: 0, stance: "walking" },
        step * FRAME,
        FRAME
      );
      swings.push(swung());
    }

    expect(most(swings.slice(0, 4))).toBeLessThan(0.1);
    expect(most(swings.slice(60))).toBeGreaterThan(0.2);

    for (let step = 240; step < 400; step += 1) {
      kotako.update(
        { kind: "idle", slope: 0, stance: "standing" },
        step * FRAME,
        FRAME
      );
    }

    expect(swung()).toBeLessThan(0.01);
  });
});

/** Kotako after so many seconds on the move, a frame at a time. */
const afterMoving = (seconds: number): Kotako => {
  const kotako = createKotako();

  for (let step = 1; step <= seconds / FRAME; step += 1) {
    kotako.update(
      { kind: "walking", slope: 0.2, stance: "walking" },
      step * FRAME,
      FRAME
    );
  }

  return kotako;
};

/** Which way Kotako's body is turned about the upright. */
const turnOf = ({ group }: Kotako): number =>
  group.children[0]?.rotation.y ?? Number.NaN;

/** How far on from its own middle Kotako's body is carried. */
const carriedOf = ({ group }: Kotako): number =>
  group.children[0]?.position.x ?? Number.NaN;

describe("how Kotako swims", () => {
  it("opens its arms slowly and snaps them shut, once to a stroke", () => {
    const stroke = Array.from({ length: 100 }, (_, step) =>
      strokeAt(step / 100)
    );

    const widest = stroke.indexOf(most(stroke));

    expect(strokeAt(0)).toBe(0);
    expect(most(stroke)).toBeGreaterThan(0.99);
    // It takes three times as long to open them as to shut them.
    expect(widest).toBeGreaterThan(55);
    expect(strokeAt(0.9)).toBe(0);
    expect(strokeAt(3.25)).toBeCloseTo(strokeAt(0.25), 6);
  });

  it("crawls for the first moments of a journey, and then lets go of the sand", () => {
    const setOff = heldBy(afterMoving(1));
    const swimming = heldBy(afterMoving(5));

    expect(setOff.lift).toBeLessThan(0.1);
    expect(swimming.lift).toBeGreaterThan(0.6);
    expect(swimming.lift).toBeLessThan(1);
  });

  it("swims mantle first: turned right about, and tipped back almost flat", () => {
    const swimming = afterMoving(5);
    const held = heldBy(swimming);

    expect(turnOf(swimming)).toBeCloseTo(Math.PI, 1);
    expect(held.lean).toBeGreaterThan(1.2);
    expect(held.lean).toBeLessThan(1.5);
    // It does not lean into a slope it is not touching.
    expect(held.lean).toBeCloseTo(heldBy(afterMoving(5.01)).lean, 1);
  });

  it("trails every arm behind it, together, and opens them all at once to take a stroke", () => {
    const shoulders = new Map<number, number[]>();
    const kotako = afterMoving(5);

    for (let step = 0; step < 120; step += 1) {
      kotako.update(
        { kind: "walking", slope: 0, stance: "walking" },
        5 + step * FRAME,
        FRAME
      );
      const held = heldBy(kotako);

      for (let arm = 0; arm < ARMS; arm += 1) {
        shoulders.set(arm, [
          ...(shoulders.get(arm) ?? []),
          shoulder(held, arm),
        ]);
      }

      // No arm is out of step with the one beside it by more than the water moves it.
      expect(Math.abs(shoulder(held, 0) - shoulder(held, 4))).toBeLessThan(0.2);
      expect(curled(held, 2)).toBeLessThan(0.5);
    }

    for (const bends of shoulders.values()) {
      // All but straight back at the least, and opened out at the most.
      expect(least(bends)).toBeLessThan(-1.3);
      expect(most(bends)).toBeGreaterThan(-1.15);
      expect(most(bends)).toBeLessThan(-0.9);
    }
  });

  it("is sent on by each stroke and fills its mantle for the next", () => {
    const kotako = afterMoving(5);
    const carried: number[] = [];
    const filled: number[] = [];

    for (let step = 0; step < 150; step += 1) {
      kotako.update(
        { kind: "walking", slope: 0, stance: "walking" },
        5 + step * FRAME,
        FRAME
      );
      carried.push(carriedOf(kotako));
      filled.push(heldBy(kotako).wide);
    }

    expect(most(carried) - least(carried)).toBeGreaterThan(0.1);
    expect(most(filled) - least(filled)).toBeGreaterThan(0.06);
  });

  it("comes down onto the sand again as soon as it stops, facing the way it came", () => {
    const kotako = afterMoving(5);

    for (let step = 0; step < 120; step += 1) {
      kotako.update(
        { kind: "idle", slope: 0, stance: "standing" },
        5 + step * FRAME,
        FRAME
      );
    }

    expect(Math.abs(heldBy(kotako).lift)).toBeLessThan(0.01);
    expect(turnOf(kotako)).toBeCloseTo(0, 2);
    expect(carriedOf(kotako)).toBeCloseTo(0, 2);
    expect(shoulder(heldBy(kotako), 3)).toBeGreaterThan(-1.1);
  });

  it("is on the sand wherever no time has passed, however long the journey", () => {
    const kotako = afterMoving(5);
    kotako.update({ kind: "walking", slope: 0, stance: "walking" }, 9, 0);

    expect(heldBy(kotako).lift).toBeLessThan(0.1);
    expect(turnOf(kotako)).toBe(0);
  });
});

describe("how Kotako changes what it is doing", () => {
  it("settles into a new way of holding itself, and does not snap to it", () => {
    const kotako = createKotako();
    kotako.update({ kind: "sleeping", slope: 0, stance: "curled" }, 1, FRAME);
    const first = heldBy(kotako);

    for (let step = 2; step < 200; step += 1) {
      kotako.update(
        { kind: "sleeping", slope: 0, stance: "curled" },
        step * FRAME,
        FRAME
      );
    }

    const last = heldBy(kotako);

    expect(first.lift).toBeLessThan(0);
    expect(first.lift).toBeGreaterThan(-0.03);
    expect(last.lift).toBeCloseTo(-0.09, 2);
  });

  it("shuts its eyes faster than it sinks down", () => {
    const kotako = createKotako();

    for (let step = 1; step < 8; step += 1) {
      kotako.update(
        { kind: "sleeping", slope: 0, stance: "curled" },
        step * FRAME,
        FRAME
      );
    }

    const held = heldBy(kotako);

    expect(held.eyes).toBeLessThan(0.1);
    expect(held.lift).toBeGreaterThan(-0.06);
  });
});

/** How far up the upper lid of one of Kotako's eyes is, from shut to open. */
const lidOf = (kotako: Kotako): number => heldBy(kotako).eyes;

/** The line of Kotako's mouth: how high each end and its middle are. */
const mouthOf = ({ group }: Kotako) => {
  const mouth = group.getObjectByName("mouth");

  const corners =
    mouth instanceof Mesh ? mouth.geometry.getAttribute("position") : null;

  const middle = (corners?.count ?? 0) / 2 - 1;

  return {
    end: corners?.getY(0) ?? Number.NaN,
    low: corners?.getY(middle + 1) ?? Number.NaN,
    middle: corners?.getY(middle) ?? Number.NaN,
  };
};

/** One of Kotako's eyes, whole. */
const eyeOf = ({ group }: Kotako): Object3D =>
  group.getObjectByName("eye") ?? MISSING;

/** What Kotako's skin is multiplied by: red, green and blue. */
const tintOf = (kotako: Kotako, skin: MeshLambertMaterial): number[] => {
  expect(meshesOf(kotako).some((mesh) => mesh.material === skin)).toBeTruthy();

  return skin.color.toArray();
};

const shutAt = (seconds: number): boolean =>
  holding("idle", "standing", seconds).eyes < 0.1;

describe("Kotako's face", () => {
  it("is content with nothing the matter, and its skin is its own colour", () => {
    const skin = new MeshLambertMaterial({ vertexColors: true });
    const kotako = createKotako(() => skin);
    kotako.update({ kind: "idle", slope: 0, stance: "standing" }, 1, 0);
    const mouth = mouthOf(kotako);

    expect(lidOf(kotako)).toBeCloseTo(FACES.content.open, 5);
    expect(mouth.end).toBeGreaterThan(mouth.middle);
    expect(tintOf(kotako, skin)).toStrictEqual([1, 1, 1]);
  });

  it("goes with what Kotako is doing: bent to its work, its lids come down", () => {
    const kotako = createKotako();
    kotako.update({ kind: "posting", slope: 0, stance: "standing" }, 1, 0);

    expect(lidOf(kotako)).toBeCloseTo(FACES.focused.open, 5);
  });

  it("shows how Kotako feels, when it is told", () => {
    const skin = new MeshLambertMaterial({ vertexColors: true });
    const kotako = createKotako(() => skin);

    kotako.update(
      {
        feeling: { ...AT_EASE, mood: -0.8 },
        kind: "idle",
        slope: 0,
        stance: "standing",
      },
      1,
      0
    );

    const cross = mouthOf(kotako);
    const [red = 0, green = 0] = tintOf(kotako, skin);

    // A frown, and a flush.
    expect(cross.end).toBeLessThan(cross.middle);
    expect(lidOf(kotako)).toBeCloseTo(FACES.grumpy.open, 5);
    expect(red).toBeGreaterThan(1);
    expect(green).toBeLessThan(1);
  });

  it("is worried in a surge, and goes pale", () => {
    const skin = new MeshLambertMaterial({ vertexColors: true });
    const kotako = createKotako(() => skin);

    kotako.update(
      { kind: "idle", sea: "surge", slope: 0, stance: "standing" },
      1,
      0
    );

    expect(lidOf(kotako)).toBeCloseTo(FACES.worried.open, 5);
    expect(eyeOf(kotako).scale.x).toBeCloseTo(1 + FACES.worried.wide, 5);
    expect(tintOf(kotako, skin).every((part) => part > 1)).toBeTruthy();
  });

  it("wears a face it is told to, whatever it is doing", () => {
    const kotako = createKotako();

    kotako.update(
      { face: "surprised", kind: "posting", slope: 0, stance: "standing" },
      1,
      0
    );

    const mouth = mouthOf(kotako);

    expect(eyeOf(kotako).scale.x).toBeCloseTo(1 + FACES.surprised.wide, 5);
    expect(mouth.middle - mouth.low).toBeGreaterThan(0.04);
  });

  it("keeps its eyes shut asleep, whatever face it is told to wear", () => {
    const kotako = createKotako();

    kotako.update(
      { face: "surprised", kind: "sleeping", slope: 0, stance: "curled" },
      1,
      0
    );

    expect(lidOf(kotako)).toBeCloseTo(0, 10);
  });

  it("tips its whole head to one side for a face that does", () => {
    const kotako = createKotako();
    const look = { kind: "idle", slope: 0, stance: "standing" } as const;
    kotako.update(look, 0, 0);
    const level = heldBy(kotako).headTilt;
    kotako.update({ ...look, face: "silly" }, 0, 10);

    expect(heldBy(kotako).headTilt - level).toBeCloseTo(FACES.silly.tilt, 5);
  });

  it("comes to a new face over a few moments, and not at once", () => {
    const kotako = createKotako();
    const look = { kind: "idle", slope: 0, stance: "standing" } as const;
    kotako.update(look, 1, 0);
    kotako.update({ ...look, face: "sleepy" }, 1 + FRAME, FRAME);
    const begun = lidOf(kotako);

    for (let step = 2; step < 120; step += 1) {
      kotako.update({ ...look, face: "sleepy" }, 1 + step * FRAME, FRAME);
    }

    expect(begun).toBeLessThan(1);
    expect(begun).toBeGreaterThan(0.9);
    expect(lidOf(kotako)).toBeCloseTo(FACES.sleepy.open, 2);
  });

  it("blinks twice now and then, one straight after the other", () => {
    // Every third blink is two. A blink comes at 2.15 seconds and every
    // 4.3 after it, and the third of them, at 10.75, is the first doubled.
    expect([10.8, 11, 11.1, 11.3].map(shutAt)).toStrictEqual([
      true,
      false,
      true,
      false,
    ]);
    expect([2.2, 2.5, 6.5, 6.8].map(shutAt)).toStrictEqual([
      true,
      false,
      true,
      false,
    ]);
  });
});
