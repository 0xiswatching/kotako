import { describe, expect, it } from "bun:test";

import { Mesh, MeshLambertMaterial, Vector3 } from "three";
import type { BufferGeometry, Object3D } from "three";

import { createAnimals, settledAt } from "../../../src/client/scene/animals.ts";
import type { Animals, Roaming } from "../../../src/client/scene/animals.ts";
import { createGround } from "../../../src/client/scene/ground.ts";
import { toGround, toMap } from "../../../src/client/scene/island.ts";
import type { Vec } from "../../../src/client/scene/kit.ts";
import { HAUNTS } from "../../../src/client/scene/layout.ts";
import { turnBetween } from "../../../src/client/scene/maths.ts";
import {
  BEAK,
  BIRD_BACK,
  BIRD_BREAST,
  BIRD_LEG,
  BURROW,
  CRAB,
  CRAB_PALE,
  EYE,
  FROG_BACKS,
  FROG_THROAT,
  RABBIT_COATS,
  SCUT,
  shade,
} from "../../../src/client/scene/palette.ts";
import type { Rgb } from "../../../src/client/scene/palette.ts";
import { ANIMALS, roam } from "../../../src/client/scene/roaming.ts";
import type {
  Animal,
  Roamer,
  Whereabouts,
} from "../../../src/client/scene/roaming.ts";
import type { Staged } from "../../../src/client/scene/staging.ts";
import { PLACES } from "../../../src/world/map.ts";
import type { PlaceId } from "../../../src/world/map.ts";

const ground = createGround();
const material = new MeshLambertMaterial();

/** Kotako off at the far corner of the map, doing nothing in particular. */
const AWAY: Staged = {
  at: { x: 0, y: 0 },
  heading: 0,
  kind: "idle",
  stance: "standing",
};

/** Everything the animals are told but the time. */
type Setting = Omit<Roaming, "seconds">;

const DAY: Setting = { dark: 0, hour: 12, kotako: AWAY };
const DUSK: Setting = { dark: 0.5, hour: 20.4, kotako: AWAY };
const NIGHT: Setting = { dark: 1, hour: 23, kotako: AWAY };
const BEFORE_DAWN: Setting = { dark: 1, hour: 3, kotako: AWAY };
const MORNING: Setting = { dark: 0, hour: 7, kotako: AWAY };

/** Kotako sat where a place's animals are watched from, watching them. */
const watchingAt = (place: PlaceId): Staged => ({
  at: HAUNTS[place]?.from ?? PLACES[place],
  heading: 0,
  kind: "watching",
  stance: "sat",
});

/** One animal as it is drawn: the parts of it that a test looks at. */
interface Drawn {
  animal: Animal;
  /** Which of `ANIMALS` it is. */
  index: number;
  /** What is moved about the island and turned. */
  root: Object3D;
  /** What leans and bobs, with everything else hung on it. */
  frame: Object3D;
  body: Object3D;
  /** What is hung on the front of it: a head, or on a frog its throat. */
  front: Object3D;
  /** The wings of a bird, left then right. */
  wings: readonly Object3D[];
}

const drawn = (animals: Animals): Drawn[] =>
  ANIMALS.flatMap((animal, index) => {
    const root = animals.group.children[index];
    const [frame] = root?.children ?? [];
    const [body, front, ...wings] = frame?.children ?? [];

    return root && frame && body && front
      ? [{ animal, body, frame, front, index, root, wings }]
      : [];
  });

/** The animals as they are first made, before anything is asked of them. */
const MADE = drawn(createAnimals(ground, material));
const RABBITS = MADE.filter(({ animal }) => animal.kind === "rabbits");
const FROGS = MADE.filter(({ animal }) => animal.kind === "frogs");
const BIRDS = MADE.filter(({ animal }) => animal.kind === "birds");

/** The seeds of some animals, which is a short way to say which they are. */
const seedsOf = (some: readonly Drawn[]): number[] =>
  some.map(({ animal }) => animal.seed);

/** What a part is made of, in the order its pieces are hung. */
const madeOf = (part: Object3D): string =>
  part.children.map((child) => child.type).join(" ");

/** A number to three places, which is as fine as any pose is set. */
const PLACES_KEPT = 1000;

const rounded = (value: number): number =>
  Math.round(value * PLACES_KEPT) / PLACES_KEPT;

/** An animal is built facing along x, standing up in y, with its sides in z. */
const ALONG = 0;
const UP = 1;
const ACROSS = 2;

/** One flat triangle of a part, in the part's own space. */
interface Facet {
  colour: Rgb;
  corners: readonly Vec[];
  /** How high its middle is. */
  height: number;
}

const CORNERS = [0, 1, 2] as const;

const facetsOf = (part: Object3D): Facet[] => {
  const facets: Facet[] = [];

  part.traverse((child) => {
    if (child instanceof Mesh) {
      const geometry: BufferGeometry = child.geometry;
      const at = geometry.getAttribute("position");
      const colours = geometry.getAttribute("color");

      for (let first = 0; first < at.count; first += CORNERS.length) {
        const corners = CORNERS.map((step): Vec => [
          at.getX(first + step),
          at.getY(first + step),
          at.getZ(first + step),
        ]);

        facets.push({
          colour: [
            colours.getX(first),
            colours.getY(first),
            colours.getZ(first),
          ],
          corners,
          height:
            corners.reduce((sum, corner) => sum + corner[UP], 0) /
            corners.length,
        });
      }
    }
  });

  return facets;
};

/** A colour is kept to fewer places once it is drawn than it was mixed to. */
const AS_DRAWN = 1e-6;

const isColour = (colour: Rgb, of: Rgb): boolean =>
  colour.every(
    (channel, index) => Math.abs(channel - (of[index] ?? 0)) < AS_DRAWN
  );

/** No facet is made lighter or darker than its colour by more than this. */
const VARIED = 0.07;

/** Whether a colour is another one made only a little lighter or darker. */
const isShadeOf = (colour: Rgb, of: Rgb): boolean => {
  const by = colour[0] / of[0];

  return Math.abs(by - 1) < VARIED && isColour(colour, shade(of, by));
};

const cornersOf = (facets: readonly Facet[]): Vec[] =>
  facets.flatMap((facet) => facet.corners);

/** Every corner of a part. */
const allOf = (part: Object3D): Vec[] => cornersOf(facetsOf(part));

/** The corners of the facets of a part that are just one colour. */
const coloured = (part: Object3D, colour: Rgb): Vec[] =>
  cornersOf(facetsOf(part).filter((facet) => isColour(facet.colour, colour)));

/** The facets of a part that are in the shades of any of some colours. */
const inShadesOf = (part: Object3D, colours: readonly Rgb[]): Facet[] =>
  facetsOf(part).filter((facet) =>
    colours.some((colour) => isShadeOf(facet.colour, colour))
  );

/** The facets of a part that are in the shades of none of some colours. */
const otherThan = (part: Object3D, colours: readonly Rgb[]): Facet[] =>
  facetsOf(part).filter(
    (facet) => !colours.some((colour) => isShadeOf(facet.colour, colour))
  );

/** How high some facets are, on the whole. */
const heightOf = (facets: readonly Facet[]): number =>
  facets.reduce((sum, facet) => sum + facet.height, 0) / facets.length;

/** The least and the most of some corners, one way. */
const span = (
  corners: readonly Vec[],
  way: number
): readonly [least: number, most: number] => {
  const each = corners.map((corner) => corner[way] ?? 0);

  return [Math.min(...each), Math.max(...each)];
};

/** How many corners are on the left of the middle, and how many on the right. */
const onEachSide = (
  corners: readonly Vec[]
): readonly [left: number, right: number] => [
  corners.filter((corner) => corner[ACROSS] < 0).length,
  corners.filter((corner) => corner[ACROSS] > 0).length,
];

/**
 * How many flat pieces some facets are the faces of. A piece that is seen
 * from both of its sides has two faces, on the same three corners.
 */
const leavesIn = (facets: readonly Facet[]): number =>
  new Set(
    facets.map(({ corners }) =>
      corners
        .map((corner) => corner.map(rounded).join(","))
        .toSorted()
        .join(" ")
    )
  ).size;

/** How many times life size a kind is drawn, for each size of it there is. */
const timesLife = (kind: Roamer): number[] => [
  ...new Set(
    MADE.filter(({ animal }) => animal.kind === kind).flatMap(
      ({ animal, root }) =>
        root.scale.toArray().map((scale) => rounded(scale / animal.size))
    )
  ),
];

const ascending = (one: number, other: number): number => one - other;

/** How long one frame lasts, in seconds. */
const FRAME = 1 / 30;

/** How long an animal takes to start on a thing or to leave off it, at most. */
const EASED = 0.5;

/** Whether an animal has sat down and is wholly at whatever it does sitting. */
const isAtIt = (where: Whereabouts): boolean =>
  where.sat > EASED && where.left > EASED;

/** How long an animal takes to turn to face the way it is about to go, at most. */
const TURNED = 0.3;

/**
 * Has the animals go about for a while, a frame at a time, and shows each
 * one as it is drawn beside where the roaming says it is.
 */
const watch = (
  setting: Setting,
  seconds: number,
  see: (one: Drawn, where: Whereabouts) => void
): void => {
  const animals = createAnimals(ground, material);
  const all = drawn(animals);
  const settled = settledAt(setting.hour);
  // Only the eels, which the picture calls frogs, go down for the night.
  const settledFor = (kind: Roamer): number => (kind === "frogs" ? settled : 0);

  for (let at = 0; at < seconds; at += FRAME) {
    animals.update({ ...setting, seconds: at });
    const everywhere = roam(at, settledFor);

    for (const one of all) {
      const where = everywhere[one.index];

      if (where) {
        see(one, where);
      }
    }
  }
};

/** How far off the ground under it an animal is. */
const liftOf = ({ root }: Drawn): number =>
  root.position.y - ground.heightAt(root.position.x, root.position.z);

/** How a rabbit or a bird holds itself: its lean, its height and its head. */
const poseOf = ({ frame, front }: Drawn): string =>
  [frame.rotation.z, frame.position.y, front.rotation.y, front.rotation.z]
    .map(rounded)
    .join(" ");

/** How a bird holds its wings: each one's turn back, then how it hangs. */
const wingsOf = ({ wings }: Drawn): string =>
  wings
    .flatMap((wing) => [rounded(wing.rotation.y), rounded(wing.rotation.x)])
    .join(" ");

/** A wing folded back along each side, its edge hanging down. */
const FOLDED = "1.4 -0.85 -1.4 0.85";

/** How tall an eel gets with breathing alone, and a little over. */
const BREATH = 1.07;

/** How tall an eel stands at full stretch, and a little over. */
const TALLEST = 1.52;

/** Each stay an eel stretches up tall in, over two minutes. */
const stretchedIn = (setting: Setting): Set<string> => {
  const sits = new Set<string>();

  watch(setting, 120, ({ animal, front: eel, index }, where) => {
    if (animal.kind === "frogs" && eel.scale.y > BREATH) {
      sits.add(`${index} in sit ${where.sit}`);
    }
  });

  return sits;
};

/**
 * What a bird that has sat down is seen to be doing, if anything: dipped
 * forward, with its head turned, or with a wing not folded right back.
 */
const doingsOf = ({ frame, front: head, wings: [left] }: Drawn): string[] => {
  const doings: string[] = [];

  if (frame.rotation.z < -0.1) {
    doings.push("pecking");
  }

  if (Math.abs(head.rotation.y) > 0.1) {
    doings.push("looking");
  }

  if (left && left.rotation.y < 1.39) {
    doings.push("shaking");
  }

  return doings;
};

/** The tallest and the shortest the eels are seen to stand, beside full height. */
const standingIn = (
  setting: Setting
): readonly [least: number, most: number] => {
  let least = Number.POSITIVE_INFINITY;
  let most = 0;

  watch(setting, 30, ({ animal, front: eel }) => {
    if (animal.kind === "frogs") {
      least = Math.min(least, eel.scale.y);
      most = Math.max(most, eel.scale.y);
    }
  });

  return [least, most];
};

/** How far round from the way it was facing an animal has been turned. */
const turnedFrom = ({ root }: Drawn, where: Whereabouts): number =>
  Math.abs(turnBetween(where.heading, -root.rotation.y));

/** How far round from facing Kotako an animal is. */
const turnedFromKotako = ({ root }: Drawn, kotako: Staged): number => {
  const at = toMap(root.position.x, root.position.z);
  const towards = Math.atan2(kotako.at.y - at.y, kotako.at.x - at.x);

  return Math.abs(turnBetween(towards, -root.rotation.y));
};

/** The furthest any animal turns from its own way in half a minute. */
const mostTurned = (setting: Setting): number => {
  let most = 0;

  watch(setting, 30, (one, where) => {
    most = Math.max(most, turnedFrom(one, where));
  });

  return most;
};

/** As near as two angles or two heights come that are meant to be the same. */
const SAME = 1e-9;

describe("the crabs, the eels and the shrimp", () => {
  it("are each drawn once, bigger than life so that they read from afar", () => {
    expect(MADE).toHaveLength(ANIMALS.length);
    expect(timesLife("birds")).toStrictEqual([1.5]);
    expect(timesLife("frogs")).toStrictEqual([1.3]);
    expect(timesLife("rabbits")).toStrictEqual([1.2]);
  });

  it("are all of the one material, and cast shadows and take them", () => {
    const { group } = createAnimals(ground, material);
    const meshes: Mesh[] = [];

    group.traverse((child) => {
      if (child instanceof Mesh) {
        meshes.push(child);
      }
    });

    expect(meshes.length).toBeGreaterThan(ANIMALS.length);
    expect(meshes.every((mesh) => mesh.material === material)).toBeTruthy();
    expect(
      meshes.every((mesh) => mesh.castShadow && mesh.receiveShadow)
    ).toBeTruthy();
  });

  it("have a dark bead of an eye on each side of the head", () => {
    const blind = MADE.filter(({ body, front }) => {
      const [left, right] = onEachSide([
        ...coloured(body, EYE),
        ...coloured(front, EYE),
      ]);

      return left === 0 || left !== right;
    });

    expect(seedsOf(blind)).toStrictEqual([]);
  });

  it("are out at their haunts from the first, and not left in a heap", () => {
    const astray = MADE.filter(({ animal, root }) => {
      const haunt = HAUNTS[animal.place];
      const at = toMap(root.position.x, root.position.z);

      // Making room for another can push one a little way over the edge.
      return (
        !haunt ||
        Math.hypot(at.x - haunt.at.x, at.y - haunt.at.y) > haunt.reach + 1.5
      );
    });

    expect(seedsOf(astray)).toStrictEqual([]);
  });

  it("are where the roaming has them, turned the way it has them facing", () => {
    let adrift = 0;
    let askew = 0;

    watch(DAY, 60, ({ root }, where) => {
      const spot = toGround(where.at);

      adrift = Math.max(
        adrift,
        Math.hypot(root.position.x - spot.x, root.position.z - spot.z)
      );
      // The scene turns the other way round the upright from the map.
      askew = Math.max(askew, Math.abs(root.rotation.y + where.heading));
    });

    expect(adrift).toBe(0);
    expect(askew).toBe(0);
  });

  it("sit on the sand between moves, and all but the eels leave it to get about", () => {
    let offTheGround = 0;
    const highest = new Map<number, number>();

    watch(DAY, 60, (one, where) => {
      const lift = liftOf(one);

      if (where.sat > 0 || one.animal.kind === "frogs") {
        offTheGround = Math.max(offTheGround, Math.abs(lift));
      }

      if (one.animal.kind !== "frogs") {
        highest.set(one.index, Math.max(highest.get(one.index) ?? 0, lift));
      }
    });

    expect(offTheGround).toBeLessThan(SAME);
    expect(highest.size).toBe(ANIMALS.length - FROGS.length);
    expect(Math.min(...highest.values())).toBeGreaterThan(0.02);
  });

  it("face the way they are going", () => {
    const before = new Map<number, Vector3>();
    let steps = 0;
    let least = 1;

    watch(DAY, 60, ({ animal, index, root }, where) => {
      const was = before.get(index);
      const step = root.position.clone().sub(was ?? root.position);
      step.y = 0;
      const turned = animal.every - where.left > TURNED;

      // Once it has turned to go, each step it takes is straight ahead of it.
      if (where.sat === 0 && turned && step.length() > 1e-4) {
        const ahead = new Vector3(1, 0, 0).applyEuler(root.rotation);
        steps += 1;
        least = Math.min(least, ahead.dot(step.normalize()));
      }

      before.set(index, root.position.clone());
    });

    expect(steps).toBeGreaterThan(ANIMALS.length);
    expect(least).toBeGreaterThan(0.999);
  });

  it("ease into what they do once sat, and are out of it again by the time they move", () => {
    let inTheMiddle = 0;
    let atTheEnds = 0;

    watch(DAY, 120, ({ frame }, where) => {
      const lean = Math.abs(frame.rotation.z);

      if (isAtIt(where)) {
        inTheMiddle = Math.max(inTheMiddle, lean);
      }

      if (where.sat > 0 && Math.min(where.sat, where.left) < FRAME) {
        atTheEnds = Math.max(atTheEnds, lean);
      }
    });

    expect(inTheMiddle).toBeGreaterThan(0.8);
    expect(atTheEnds).toBeLessThan(0.05);
  });
});

describe("a hermit crab", () => {
  it("is a shell with the crab looking out of the front of it", () => {
    for (const { body, front } of RABBITS) {
      const [back, mouth] = span(
        inShadesOf(body, RABBIT_COATS).flatMap((facet) => facet.corners),
        ALONG
      );

      expect(madeOf(front)).toBe("Mesh");
      expect(front.position.x).toBeGreaterThan(mouth - 0.05);
      expect(front.position.x).toBeGreaterThan(back + 0.25);
      // The shell comes to a pale point, high up at the back.
      expect(span(coloured(body, SCUT), ALONG)[1]).toBeLessThan(back + 0.06);
      expect(span(coloured(body, SCUT), UP)[0]).toBeGreaterThan(0.15);
    }
  });

  it("comes in one of the shells, banded pale, and they are not all in the same one", () => {
    const worn = RABBITS.map(({ body }) =>
      RABBIT_COATS.filter((shell) => inShadesOf(body, [shell]).length > 10)
    );

    expect(worn.filter((shells) => shells.length !== 1)).toStrictEqual([]);
    expect(new Set(worn.flat()).size).toBeGreaterThan(1);

    for (const [index, { body }] of RABBITS.entries()) {
      const shell = worn[index] ?? [];

      // Whatever is not the shell's own colour is its pale band, or a leg.
      expect(otherThan(body, shell).length).toBeGreaterThan(10);
    }
  });

  it("walks on three legs a side, which are the lowest of it and wider than its shell", () => {
    for (const { body } of RABBITS) {
      const legs = [...coloured(body, CRAB), ...coloured(body, CRAB_PALE)];
      const shell = cornersOf(inShadesOf(body, RABBIT_COATS));
      const [left, right] = onEachSide(legs);

      expect(left).toBe(right);
      expect(left).toBeGreaterThan(0);
      expect(span(legs, UP)[0]).toBeCloseTo(span(allOf(body), UP)[0], 5);
      expect(span(legs, ACROSS)[1]).toBeGreaterThan(span(shell, ACROSS)[1]);
    }
  });

  it("has its eyes up on stalks, above everything else on its front", () => {
    for (const { front } of RABBITS) {
      const eyes = coloured(front, EYE);

      expect(onEachSide(eyes)[0]).toBe(onEachSide(eyes)[1]);
      expect(span(eyes, UP)[1]).toBeCloseTo(span(allOf(front), UP)[1], 5);
      expect(span(eyes, UP)[0]).toBeGreaterThan(0.08);
    }
  });

  it("holds two claws out in front, and its left is the great one", () => {
    for (const { front } of RABBITS) {
      const low = allOf(front).filter((corner) => corner[UP] < -0.02);
      const left = low.filter((corner) => corner[ACROSS] < 0);
      const right = low.filter((corner) => corner[ACROSS] > 0);

      expect(span(low, ALONG)[1]).toBeGreaterThan(0.1);
      expect(span(left, ALONG)[1] - span(left, ALONG)[0]).toBeGreaterThan(
        span(right, ALONG)[1] - span(right, ALONG)[0]
      );
    }
  });
});

describe("a garden eel", () => {
  it("is a mound of sand with the eel stood in it, and no head of its own to turn", () => {
    for (const { body, front: eel, wings } of FROGS) {
      expect(body.type).toBe("Mesh");
      expect(eel.type).toBe("Mesh");
      expect(wings).toHaveLength(0);
      expect(span(allOf(body), UP)[1]).toBeLessThan(0.04);
      expect(inShadesOf(body, [BURROW])).toHaveLength(facetsOf(body).length);
    }
  });

  it("stands many times taller than it is thick, rooted under the sand", () => {
    for (const { front: eel } of FROGS) {
      const [low, high] = span(allOf(eel), UP);
      const [, out] = span(allOf(eel), ACROSS);

      expect(low).toBeLessThan(0);
      expect(high).toBeGreaterThan(0.38);
      expect(out).toBeLessThan(0.04);
    }
  });

  it("bends over at the top to look ahead, with an eye on each side of its head", () => {
    for (const { front: eel } of FROGS) {
      const eyes = coloured(eel, EYE);
      const foot = allOf(eel).filter((corner) => corner[UP] < 0.1);

      expect(onEachSide(eyes)[0]).toBe(onEachSide(eyes)[1]);
      expect(span(eyes, UP)[0]).toBeGreaterThan(0.36);
      expect(span(eyes, ALONG)[0]).toBeGreaterThan(span(foot, ALONG)[1]);
    }
  });

  it("is banded all the way up in one of the eels' colours, and they are not all the same", () => {
    const worn = FROGS.map(({ front: eel }) =>
      FROG_BACKS.filter((band) => inShadesOf(eel, [band]).length > 0)
    );

    expect(new Set(worn.flat()).size).toBeGreaterThan(1);

    for (const { front: eel } of FROGS) {
      const pale = inShadesOf(eel, [FROG_THROAT]);
      const banded = inShadesOf(eel, FROG_BACKS);

      expect(pale.length).toBeGreaterThan(10);
      expect(banded.length).toBeGreaterThan(10);
      // The bands go right up it: there is pale above a band and below one.
      expect(Math.max(...pale.map((facet) => facet.height))).toBeGreaterThan(
        heightOf(banded)
      );
      expect(Math.min(...pale.map((facet) => facet.height))).toBeLessThan(
        heightOf(banded)
      );
    }
  });
});

describe("a cleaner shrimp", () => {
  it("has a head, and a feeler hinged at each side of it that reaches out its own side", () => {
    for (const { front: head, wings } of BIRDS) {
      const [left, right] = wings;

      expect(madeOf(head)).toBe("Mesh");
      expect(wings).toHaveLength(2);
      expect(left?.position.z).toBeLessThan(0);
      expect(right?.position.z).toBe(-(left?.position.z ?? 0));
      expect(left?.position.x).toBeGreaterThan(head.position.x);
      expect(span(allOf(left ?? head), ACROSS)[0]).toBeLessThan(-0.25);
      expect(span(allOf(right ?? head), ACROSS)[1]).toBeGreaterThan(0.25);
    }
  });

  it("is red above and pale underneath", () => {
    for (const { body } of BIRDS) {
      const back = inShadesOf(body, [BIRD_BACK]);
      const under = inShadesOf(body, [BIRD_BREAST]);

      expect(back.length).toBeGreaterThan(10);
      expect(under.length).toBeGreaterThan(4);
      expect(heightOf(back)).toBeGreaterThan(heightOf(under));
    }
  });

  it("carries a white spike out in front of its eyes", () => {
    for (const { front: head } of BIRDS) {
      const spike = coloured(head, BEAK);

      expect(spike.length).toBeGreaterThan(0);
      expect(span(spike, ALONG)[1]).toBeCloseTo(span(allOf(head), ALONG)[1], 5);
      expect(span(spike, ALONG)[1]).toBeGreaterThan(
        span(coloured(head, EYE), ALONG)[1] + 0.05
      );
    }
  });

  it("has a flat fan of a tail out behind, and flat feelers, each with a face above and below", () => {
    for (const { body, wings } of BIRDS) {
      const tail = facetsOf(body).filter(
        (facet) =>
          isColour(facet.colour, BEAK) ||
          isColour(facet.colour, shade(BEAK, 0.88))
      );

      expect(leavesIn(tail)).toBe(1);
      expect(tail).toHaveLength(2);
      expect(span(cornersOf(tail), ALONG)[0]).toBeCloseTo(
        span(allOf(body), ALONG)[0],
        5
      );

      for (const feeler of wings) {
        expect(facetsOf(feeler)).toHaveLength(4);
        expect(leavesIn(facetsOf(feeler))).toBe(2);
      }
    }
  });

  it("stands on three thin legs a side, which are the lowest of it", () => {
    for (const { body } of BIRDS) {
      const legs = coloured(body, BIRD_LEG);
      const [left, right] = onEachSide(legs);

      expect(left).toBe(right);
      expect(left).toBeGreaterThan(0);
      expect(span(legs, UP)[0]).toBeCloseTo(span(allOf(body), UP)[0], 5);
      expect(span(legs, UP)[0]).toBeCloseTo(0, 2);
    }
  });
});

describe("a crab in the middle of a step, and an eel as it shifts", () => {
  it("are tipped one way as they set off and the other as they land, an eel further", () => {
    const steepest = new Map<Roamer, number>();
    let wrongWay = 0;

    watch(DAY, 60, ({ animal, frame, front }, where) => {
      if (animal.kind === "rabbits" && where.hop > 0) {
        const lean = frame.rotation.z;
        wrongWay += Math.sign(lean) === Math.sign(0.5 - where.hop) ? 0 : 1;
        steepest.set("rabbits", Math.max(steepest.get("rabbits") ?? 0, lean));
      }

      if (animal.kind === "frogs") {
        // The burrow stays level: it is the eel that leans, and sways too.
        wrongWay += frame.rotation.z === 0 ? 0 : 1;
        steepest.set(
          "frogs",
          Math.max(steepest.get("frogs") ?? 0, Math.abs(front.rotation.z))
        );
      }
    });

    expect(wrongWay).toBe(0);
    expect(steepest.get("rabbits")).toBeCloseTo(0.32, 1);
    expect(steepest.get("frogs")).toBeGreaterThan(0.5);
    expect(steepest.get("frogs")).toBeLessThan(0.65);
  });
});

describe("a crab that has stopped", () => {
  it("nibbles, or sits up on its haunches, or only sits, and not the same every time", () => {
    const leans = new Map<number, Set<number>>();
    const still = new Set<string>();

    watch(DAY, 120, (one, where) => {
      if (one.animal.kind === "rabbits" && isAtIt(where)) {
        const seen = leans.get(one.index) ?? new Set<number>();
        leans.set(one.index, seen.add(rounded(one.frame.rotation.z)));
      }

      if (one.animal.kind === "rabbits" && one.frame.rotation.z === 0) {
        still.add(poseOf(one));
      }
    });

    const each = [...leans.values()];
    const all = new Set(each.flatMap((seen) => [...seen]));

    // Nose a little down to nibble, level to sit, and reared right up.
    expect([...all].toSorted(ascending)).toStrictEqual([-0.06, 0, 0.8]);
    expect(Math.min(...each.map((seen) => seen.size))).toBeGreaterThan(1);
    expect([...still]).toStrictEqual(["0 0 0 0"]);
  });

  it("rises on its haunches to sit up, head held level, and looks one way and the other", () => {
    const tipped = new Set<number>();
    let lowest = Number.POSITIVE_INFINITY;
    let leftmost = 0;
    let rightmost = 0;

    watch(DAY, 120, ({ animal, frame, front: head }, where) => {
      if (animal.kind === "rabbits" && isAtIt(where) && frame.rotation.z > 0) {
        tipped.add(rounded(head.rotation.z));
        lowest = Math.min(lowest, frame.position.y);
        leftmost = Math.min(leftmost, head.rotation.y);
        rightmost = Math.max(rightmost, head.rotation.y);
      }
    });

    // Reared most of the way up, with its head tipped most of the way back down.
    expect([...tipped]).toStrictEqual([-0.62]);
    expect(lowest).toBeGreaterThan(0.08);
    expect(leftmost).toBeLessThan(-0.4);
    expect(rightmost).toBeGreaterThan(0.4);
  });

  it("puts its nose down to nibble, and chews", () => {
    let furthestDown = 0;
    let furthestUp = Number.NEGATIVE_INFINITY;
    let aside = 0;

    watch(DAY, 120, ({ animal, frame, front: head }, where) => {
      if (animal.kind === "rabbits" && isAtIt(where) && frame.rotation.z < 0) {
        furthestDown = Math.min(furthestDown, head.rotation.z);
        furthestUp = Math.max(furthestUp, head.rotation.z);
        aside = Math.max(aside, Math.abs(head.rotation.y));
      }
    });

    expect(furthestUp).toBeLessThan(-0.4);
    expect(furthestUp - furthestDown).toBeGreaterThan(0.1);
    expect(aside).toBe(0);
  });
});

describe("an eel in its burrow", () => {
  it("breathes and sways all the time, and stretches up tall for some of its stays", () => {
    let shortest = Number.POSITIVE_INFINITY;
    let tallest = 0;
    let tallestOnTheTurn = 0;
    const leans = new Set<number>();

    watch(DAY, 60, ({ animal, front: eel }, where) => {
      if (animal.kind === "frogs") {
        shortest = Math.min(shortest, eel.scale.y);
        tallest = Math.max(tallest, eel.scale.y);
        leans.add(rounded(eel.rotation.z));
        // It gets no thicker for standing taller.
        expect(eel.scale.x).toBe(1);
      }

      if (animal.kind === "frogs" && where.sat === 0) {
        tallestOnTheTurn = Math.max(tallestOnTheTurn, eel.scale.y);
      }
    });

    expect(shortest).toBeGreaterThan(0.93);
    expect(shortest).toBeLessThan(0.95);
    expect(tallestOnTheTurn).toBeGreaterThan(1.05);
    expect(tallestOnTheTurn).toBeLessThan(BREATH);
    expect(tallest).toBeGreaterThan(1.45);
    expect(leans.size).toBeGreaterThan(50);
  });

  it("is one of fewer that stand tall as the light goes, with none standing then that did not by day", () => {
    const byDay = stretchedIn(DAY);
    const atDusk = stretchedIn({ ...DAY, dark: 1 });

    expect(atDusk.size).toBeGreaterThan(0);
    expect(byDay.size).toBeGreaterThan(atDusk.size);
    expect([...atDusk].filter((sit) => !byDay.has(sit))).toStrictEqual([]);
  });
});

describe("a shrimp on the move", () => {
  it("keeps its wings folded back along its sides to hop, and holds itself level", () => {
    const wings = new Set<string>();
    const leans = new Set<number>();

    watch(DAY, 60, (one, where) => {
      if (one.animal.kind === "birds" && where.sat === 0 && !where.flying) {
        wings.add(wingsOf(one));
        leans.add(rounded(one.frame.rotation.z));
      }
    });

    expect([...wings]).toStrictEqual([FOLDED]);
    expect([...leans]).toStrictEqual([0]);
  });

  it("spreads its wings to fly and beats them, one the mirror of the other, nose up", () => {
    const leans = new Set<number>();
    let swept = 0;
    let lopsided = 0;
    let lowest = 0;
    let highest = 0;

    watch(DAY, 60, ({ animal, frame, wings: [left, right] }, where) => {
      if (animal.kind === "birds" && where.flying && left && right) {
        leans.add(rounded(frame.rotation.z));
        swept = Math.max(swept, Math.abs(left.rotation.y), right.rotation.y);
        lopsided = Math.max(
          lopsided,
          Math.abs(left.rotation.x + right.rotation.x)
        );
        lowest = Math.min(lowest, right.rotation.x);
        highest = Math.max(highest, right.rotation.x);
      }
    });

    expect([...leans]).toStrictEqual([0.22]);
    expect(swept).toBe(0);
    expect(lopsided).toBeLessThan(SAME);
    expect(highest - lowest).toBeGreaterThan(1.5);
  });
});

describe("a shrimp that has stopped", () => {
  it("pecks at the ground, or looks sharply about, or shakes out its wings, one thing to a sit", () => {
    const sits = new Map<string, Set<string>>();

    watch(DAY, 120, (one, where) => {
      if (one.animal.kind === "birds" && isAtIt(where)) {
        const sit = `${one.index} in sit ${where.sit}`;
        const doings = sits.get(sit) ?? new Set<string>();

        for (const doing of doingsOf(one)) {
          doings.add(doing);
        }

        sits.set(sit, doings);
      }
    });

    const each = [...sits.values()];

    expect(new Set(each.flatMap((doings) => [...doings]))).toStrictEqual(
      new Set(["looking", "pecking", "shaking"])
    );
    expect(Math.max(...each.map((doings) => doings.size))).toBe(1);
  });

  it("looks one way and then the other all at once, and dips right down to peck", () => {
    const glances = new Set<number>();
    let deepest = 0;

    watch(DAY, 120, ({ animal, frame, front: head }, where) => {
      if (animal.kind === "birds" && isAtIt(where)) {
        glances.add(rounded(head.rotation.y));
        deepest = Math.min(deepest, frame.rotation.z);
      }
    });

    expect([...glances].toSorted(ascending)).toStrictEqual([-0.6, 0, 0.6]);
    expect(deepest).toBeLessThan(-0.8);
  });
});

describe("the night", () => {
  it("has the eels drawn right down into their burrows, and still", () => {
    const from = new Map<number, Vector3>();
    let stirred = 0;

    watch(NIGHT, 30, (one) => {
      if (one.animal.kind === "frogs") {
        const first = from.get(one.index) ?? one.root.position.clone();
        from.set(one.index, first);
        stirred = Math.max(stirred, first.distanceTo(one.root.position));
      }
    });

    const [least, most] = standingIn(NIGHT);

    expect(most).toBeLessThan(0.1);
    expect(least).toBeGreaterThan(0);
    expect(stirred).toBeLessThan(SAME);
  });

  it("leaves the crabs and the shrimp up, getting about as they do by day", () => {
    const doing = new Map<Roamer, Set<string>>();
    let highest = 0;

    watch(NIGHT, 30, (one) => {
      if (one.animal.kind !== "frogs") {
        highest = Math.max(highest, liftOf(one));
        const seen = doing.get(one.animal.kind) ?? new Set<string>();
        doing.set(one.animal.kind, seen.add(poseOf(one)));
      }
    });

    expect(highest).toBeGreaterThan(0.15);
    expect(doing.get("rabbits")?.size).toBeGreaterThan(20);
    expect(doing.get("birds")?.size).toBeGreaterThan(20);
  });

  it("comes on by degrees: at dusk the eels are part of the way down", () => {
    const part = settledAt(DUSK.hour);
    const [least, most] = standingIn({ ...DUSK, dark: 1 });

    expect(part).toBeGreaterThan(0.4);
    expect(part).toBeLessThan(0.6);
    // Even the tallest of them is well short of what it stands by day.
    expect(most).toBeLessThan(TALLEST * (1 - part * 0.9));
    expect(least).toBeGreaterThan(0.3);
  });

  it("lasts until dawn, and by morning the eels are up again", () => {
    expect(standingIn(BEFORE_DAWN)[1]).toBeLessThan(0.1);
    expect(standingIn(MORNING)[0]).toBeGreaterThan(0.93);
  });
});

describe("an animal that Kotako has come to watch", () => {
  it("turns right round to look back at Kotako for some of its sits, and not for others", () => {
    const kotako = watchingAt("clams");
    const lookedBack = new Set<number>();
    const lookedAway = new Set<number>();
    let between = 0;

    watch({ ...DAY, kotako }, 120, (one, where) => {
      if (one.animal.place === "clams" && isAtIt(where)) {
        const back = turnedFromKotako(one, kotako) < SAME;
        const away = turnedFrom(one, where) < SAME;
        (back ? lookedBack : lookedAway).add(one.index);
        between += back || away ? 0 : 1;
      }
    });

    const both = [...lookedBack].filter((index) => lookedAway.has(index));

    expect(both.length).toBeGreaterThan(0);
    expect(between).toBe(0);
  });

  it("only turns round once it has sat: on the move it faces the way it is going", () => {
    let onTheMove = 0;
    let moves = 0;

    watch({ ...DAY, kotako: watchingAt("clams") }, 60, (one, where) => {
      if (one.animal.place === "clams" && where.sat === 0) {
        moves += 1;
        onTheMove = Math.max(onTheMove, turnedFrom(one, where));
      }
    });

    expect(moves).toBeGreaterThan(0);
    expect(onTheMove).toBe(0);
  });

  it("looks back alone: the animals of the other places take no notice", () => {
    let elsewhere = 0;

    watch({ ...DAY, kotako: watchingAt("clams") }, 60, (one, where) => {
      if (one.animal.place !== "clams") {
        elsewhere = Math.max(elsewhere, turnedFrom(one, where));
      }
    });

    expect(elsewhere).toBe(0);
  });

  it("takes no notice until Kotako has sat down to watch, at the spot it is watched from", () => {
    const sat = watchingAt("clams");

    expect(mostTurned({ ...DAY, kotako: sat })).toBeGreaterThan(1);
    expect(mostTurned({ ...DAY, kotako: { ...sat, stance: "walking" } })).toBe(
      0
    );
    expect(mostTurned({ ...DAY, kotako: { ...sat, kind: "idle" } })).toBe(0);
    expect(mostTurned({ ...DAY, kotako: { ...sat, at: AWAY.at } })).toBe(0);
  });

  it("sleeps through it at night if it is an eel, though a crab, being up, still looks back", () => {
    expect(mostTurned({ ...NIGHT, kotako: watchingAt("clams") })).toBe(0);
    expect(mostTurned({ ...NIGHT, kotako: watchingAt("den") })).toBeGreaterThan(
      1
    );
  });
});
