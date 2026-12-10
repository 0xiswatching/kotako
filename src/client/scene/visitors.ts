import {
  Color,
  ConeGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  OctahedronGeometry,
  Quaternion,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
} from "three";
import type { Material } from "three";

import { GESTURE_SHOWN_MS, besideKotako, fishAt } from "../../world/fish.ts";
import type { VisitorFish } from "../../world/fish.ts";
import type { Point } from "../../world/map.ts";
import { createShoal, place } from "./fish.ts";
import type { Look, Shoal } from "./fish.ts";
import { heightAt } from "./ground.ts";
import { toGround } from "./island.ts";
import { TAU, clamp, mix } from "./maths.ts";
import { SEA_GLASS, TERRACOTTA } from "./palette.ts";
import type { Rgb } from "./palette.ts";

/**
 * The fish visitors swim as. Each is drawn in its own colour and in one of a
 * few builds, a little bigger than the reef's own fish so that it can be
 * picked out, and the viewer's own has a mark over it. Where each is comes
 * from what the server said of it and the time, as it does for everyone
 * watching. What it last did plays out over it: bubbles going up, a loop,
 * a bump against Kotako, or a bit of sea glass sinking to the sand.
 */

/** No colour at all, which no turn of the wheel comes to. */
const NONE: Rgb = [0, 0, 0];

/** The colour of a fish, from its turn round the colour wheel. */
export const colourFor = (hue: number, light: number): Rgb => {
  const saturation = 0.62;
  const chroma = (1 - Math.abs(2 * light - 1)) * saturation;
  const turn = (((hue % 1) + 1) % 1) * 6;
  const second = chroma * (1 - Math.abs((turn % 2) - 1));
  const least = light - chroma / 2;

  const sides: readonly Rgb[] = [
    [chroma, second, 0],
    [second, chroma, 0],
    [0, chroma, second],
    [0, second, chroma],
    [second, 0, chroma],
    [chroma, 0, second],
  ];

  const [red, green, blue] = sides[Math.floor(turn) % sides.length] ?? NONE;

  // Worked out as it is seen, and drawn in the light the rest are drawn in.
  const colour = new Color().setRGB(
    red + least,
    green + least,
    blue + least,
    SRGBColorSpace
  );

  return [colour.r, colour.g, colour.b];
};

/** How a visitor's fish of each pattern is built, given its colour. */
export const lookFor = (hue: number, pattern: number): Look => {
  const back = colourFor(hue, 0.56);
  const belly = colourFor(hue, 0.8);
  const other = colourFor(hue + 0.5, 0.5);

  if (pattern === 1) {
    // Banded, in a darker shade of its own colour.
    return {
      back,
      band: colourFor(hue, 0.36),
      belly,
      crest: 1.2,
      deep: 0.5,
      eyed: true,
      long: 0.5,
      wide: 0.2,
    };
  }

  if (pattern === 2) {
    // Round, with a stub of a tail.
    return {
      back,
      belly,
      crest: 0.5,
      deep: 0.7,
      eyed: true,
      long: 0.46,
      rings: [
        [-0.3, 0.26, 0.26],
        [-0.16, 0.8, 0.8],
        [0.08, 1, 1],
        [0.32, 0.82, 0.84],
        [0.5, 0.22, 0.26],
      ],
      tail: 0.6,
      wide: 0.6,
    };
  }

  if (pattern === 3) {
    // Slim, with fins of the colour across the wheel from its own.
    return {
      back,
      belly,
      crest: 0.7,
      deep: 0.24,
      eyed: true,
      fins: other,
      long: 0.66,
      tail: 1.2,
      wide: 0.14,
    };
  }

  return {
    back,
    belly,
    deep: 0.4,
    eyed: true,
    fins: other,
    long: 0.52,
    wide: 0.16,
  };
};

/** How far over the sand a visitor's fish swims, in metres. */
const OVER_SAND = 1.1;

/** How far it rises and falls as it goes, in metres, and how often. */
const BOB = 0.12;
const BOB_RATE = 0.9;

/** How big it is drawn, beside its build, and how big the viewer's own is. */
const SIZE = 1.3;
const OWN_SIZE = 1.45;

/** How fast its tail goes, swimming and idling, as an angle a second. */
const STROKE_SWIMMING = 11;
const STROKE_IDLING = 4;

/** How high a loop goes, in metres. */
const LOOP_HIGH = 0.7;

/** How far into a nudge the fish is at Kotako, as a share of the gesture. */
const NUDGE_REACH = 0.85;

/** How many bubbles go up from a fish blowing them, and how high, in metres. */
const BUBBLES_EACH = 7;
const BUBBLES_RISE = 2.4;

/** How many fish may be blowing bubbles at once, as far as is drawn. */
const BLOWING_MOST = 8;

/** How far the viewer's own mark is over it, and how much it bobs. */
const MARK_HIGH = 0.8;
const MARK_BOB = 0.1;

/**
 * How far off the camera can be, in metres, before the viewer's own mark is
 * drawn bigger, so that it can still be found from far back, and the most
 * it is grown by.
 */
const MARK_FROM = 8;
const MARK_GROWN_MOST = 8;

/** How often the ring round the viewer's own fish swells, a second. */
const RING_RATE = 2.4;

/** How long before a fish's place is worked out is its heading looked at, in ms. */
const LOOK_BACK_MS = 120;

/** What a frame needs to know of the visitors' fish. */
export interface VisitorView {
  fish: readonly VisitorFish[];
  /** Whether the camera rides behind the viewer's own fish, if it has one. */
  riding?: boolean;
  /** Which of them is this viewer's, if any. */
  yours: string | null;
  /** The world time now. */
  now: number;
  /** Where Kotako is drawn, on the map. */
  kotako: Point;
}

/** Where one of the fish is, at a moment, with what it is doing put in. */
interface Placed {
  at: Point;
  lift: number;
  heading: number;
  pitch: number;
  moving: boolean;
}

/** The way from one point on the map to another, as an angle. */
const towards = (from: Point, to: Point): number =>
  Math.atan2(to.y - from.y, to.x - from.x);

/** How far through its gesture a fish is, from 0 to 1, or null if it is not in one. */
const gestureShare = (fish: VisitorFish, now: number): number | null => {
  if (fish.gesture === null) {
    return null;
  }

  const into = (now - fish.gesture.at) / GESTURE_SHOWN_MS;

  return into >= 0 && into < 1 ? into : null;
};

/** Where a fish is, and how it holds itself, at a moment. */
export const placeVisitor = (
  fish: VisitorFish,
  view: VisitorView,
  seconds: number,
  last: number
): Placed => {
  const here = fishAt(fish, view.now, view.kotako);
  const before = fishAt(fish, view.now - LOOK_BACK_MS, view.kotako);
  const moved = Math.hypot(here.x - before.x, here.y - before.y);
  const moving = moved > 0.01;
  const share = gestureShare(fish, view.now);
  const kind = share === null ? null : fish.gesture?.kind;

  // Swimming, it faces where it is going. Still, it faces Kotako if it
  // keeps by Kotako, and otherwise the way it was facing.
  let heading = last;

  if (moving) {
    heading = towards(before, here);
  } else if (fish.follows) {
    heading = towards(here, view.kotako);
  }

  let at = here;
  let pitch = 0;
  let rise = 0;

  if (share !== null && kind === "loop") {
    pitch = share * TAU;
    rise = (1 - Math.cos(share * TAU)) * (LOOP_HIGH / 2);
  }

  if (share !== null && kind === "nudge") {
    // Over to Kotako and back.
    const reach = Math.sin(Math.PI * clamp(share / NUDGE_REACH, 0, 1));
    at = {
      x: mix(here.x, view.kotako.x, reach * 0.8),
      y: mix(here.y, view.kotako.y, reach * 0.8),
    };
    heading = towards(here, view.kotako);
  }

  return {
    at,
    heading,
    lift:
      heightAt(at) +
      OVER_SAND +
      BOB * Math.sin(seconds * BOB_RATE + fish.hue * TAU) +
      rise,
    moving,
    pitch,
  };
};

/** Where the viewer's own fish is in the scene, for the camera to ride behind. */
export interface Ridden {
  x: number;
  y: number;
  z: number;
  /** The way it faces, as an angle on the map. */
  heading: number;
}

export interface Visitors {
  group: Group;
  /**
   * Draws the fish as they are, with the camera so far off, in metres, and
   * gives where the viewer's own fish is, if there is one.
   */
  update: (view: VisitorView, seconds: number, far: number) => Ridden | null;
  dispose: () => void;
}

/** What tells one set of fish from another, as they are built. */
const keyOf = (fish: readonly VisitorFish[], yours: string | null): string =>
  `${yours ?? ""}|${fish.map((one) => `${one.id}:${one.hue}:${one.pattern}`).join(",")}`;

const bubble = new IcosahedronGeometry(0.06, 0);
const shard = new OctahedronGeometry(0.11, 0);
const pointer = new ConeGeometry(0.2, 0.42, 4);
const ring = new TorusGeometry(0.6, 0.04, 3, 20);

pointer.rotateX(Math.PI);

ring.rotateX(Math.PI / 2);

const matrix = new Matrix4();
const turn = new Quaternion();
const spot = new Vector3();
const scale = new Vector3();
const upright = new Vector3(0, 1, 0);

/** Hides every one of a mesh's copies from one on, as not wanted this frame. */
const hide = (mesh: InstancedMesh, from: number): void => {
  matrix.makeScale(0, 0, 0);

  for (let index = from; index < mesh.count; index += 1) {
    mesh.setMatrixAt(index, matrix);
  }

  mesh.instanceMatrix.needsUpdate = true;
};

/** A fish's bubbles, going up from it, written into the mesh from a slot on. */
const blow = (
  bubbles: InstancedMesh,
  slot: number,
  from: { x: number; y: number; z: number },
  share: number,
  seconds: number
): void => {
  for (let one = 0; one < BUBBLES_EACH; one += 1) {
    const late = one / BUBBLES_EACH / 2;
    const up = clamp((share - late) * 2, 0, 1);
    const showing = up > 0 && up < 1;
    spot.set(
      from.x + 0.12 * Math.sin(seconds * 4 + one),
      from.y + 0.1 + up * BUBBLES_RISE,
      from.z + 0.12 * Math.cos(seconds * 3 + one)
    );
    matrix.compose(
      spot,
      turn.identity(),
      scale.setScalar(showing ? 0.7 + 0.1 * ((one * 7) % 5) : 0)
    );
    bubbles.setMatrixAt(slot * BUBBLES_EACH + one, matrix);
  }
};

/** A bit of sea glass, sinking from a fish to the sand beside Kotako, turning as it goes. */
const drop = (
  glass: InstancedMesh,
  slot: number,
  from: { x: number; y: number; z: number },
  to: Point,
  share: number,
  seconds: number
): void => {
  const by = toGround(to);
  const sink = clamp(share * 1.6, 0, 1);
  spot.set(
    mix(from.x, by.x, sink),
    mix(from.y, heightAt(to) + 0.08, sink),
    mix(from.z, by.z, sink)
  );
  turn.setFromAxisAngle(upright, seconds * 2);
  matrix.compose(spot, turn, scale.setScalar(1));
  glass.setMatrixAt(slot, matrix);
};

/** Builds the visitors' fish, with what they do and the viewer's own mark. */
export const createVisitors = (material: Material): Visitors => {
  const group = new Group();

  const bubbleMaterial = new MeshLambertMaterial({
    color: 0xe8_fb_ff,
    opacity: 0.7,
    transparent: true,
  });

  const glassMaterial = new MeshLambertMaterial({
    color: new Color(...SEA_GLASS),
    opacity: 0.85,
    transparent: true,
  });

  // The viewer's own mark is not lit, lost in the water or hidden behind
  // anything, so that it can always be found.
  const markMaterial = new MeshBasicMaterial({
    color: new Color(...TERRACOTTA),
    depthTest: false,
    fog: false,
    transparent: true,
  });

  const bubbles = new InstancedMesh(
    bubble,
    bubbleMaterial,
    BUBBLES_EACH * BLOWING_MOST
  );

  const glass = new InstancedMesh(shard, glassMaterial, BLOWING_MOST);
  const mark = new Mesh(pointer, markMaterial);
  const halo = new Mesh(ring, markMaterial);
  mark.renderOrder = 10;
  halo.renderOrder = 10;
  bubbles.frustumCulled = false;
  glass.frustumCulled = false;
  group.add(bubbles, glass, mark, halo);

  let shoal: Shoal | null = null;
  let drawnFor = "";
  const headings = new Map<string, number>();

  /** Builds the mesh afresh for a new set of fish. */
  const rebuild = (
    fish: readonly VisitorFish[],
    yours: string | null
  ): void => {
    if (shoal) {
      group.remove(shoal.mesh);
      shoal.mesh.geometry.dispose();
    }

    shoal =
      fish.length === 0
        ? null
        : createShoal(
            material,
            fish.map((one) => ({
              count: 1,
              look: lookFor(one.hue, one.pattern),
            }))
          );

    if (shoal) {
      group.add(shoal.mesh);
    }

    drawnFor = keyOf(fish, yours);
  };

  /** Puts the viewer's own mark over its fish, and the ring round it. */
  const markOut = (
    at: { x: number; y: number; z: number },
    seconds: number,
    far: number
  ): void => {
    const grown = clamp(far / MARK_FROM, 1, MARK_GROWN_MOST);
    mark.visible = true;
    mark.scale.setScalar(grown);
    mark.position.set(
      at.x,
      at.y + (MARK_HIGH + MARK_BOB * Math.sin(seconds * 3)) * grown,
      at.z
    );
    mark.rotation.y = seconds;
    halo.visible = true;
    halo.position.set(at.x, at.y, at.z);
    halo.scale.setScalar(1 + 0.15 * Math.sin(seconds * RING_RATE * TAU));
  };

  const update = (
    view: VisitorView,
    seconds: number,
    far: number
  ): Ridden | null => {
    if (keyOf(view.fish, view.yours) !== drawnFor) {
      rebuild(view.fish, view.yours);
    }

    let blown = 0;
    let dropped = 0;
    let ridden: Ridden | null = null;
    mark.visible = false;
    halo.visible = false;

    for (const [index, fish] of view.fish.entries()) {
      const placed = placeVisitor(
        fish,
        view,
        seconds,
        headings.get(fish.id) ?? 0
      );

      headings.set(fish.id, placed.heading);
      const own = fish.id === view.yours;
      const drawn = shoal?.drawn[index];

      if (drawn && shoal) {
        place(
          drawn,
          {
            at: placed.at,
            heading: placed.heading,
            lift: placed.lift,
            pitch: placed.pitch,
            size: own ? OWN_SIZE : SIZE,
            stroke:
              seconds * (placed.moving ? STROKE_SWIMMING : STROKE_IDLING) +
              fish.hue * TAU,
          },
          shoal.positions
        );
      }

      const ground = toGround(placed.at);

      if (own) {
        ridden = {
          heading: placed.heading,
          x: ground.x,
          y: placed.lift,
          z: ground.z,
        };
        markOut(ridden, seconds, far);
      }

      const share = gestureShare(fish, view.now) ?? -1;
      const kind = share < 0 ? null : fish.gesture?.kind;
      const from = { x: ground.x, y: placed.lift, z: ground.z };

      if (kind === "bubbles" && blown < BLOWING_MOST) {
        blow(bubbles, blown, from, share, seconds);
        blown += 1;
      }

      if (kind === "glass" && dropped < BLOWING_MOST) {
        const to = besideKotako(`${fish.id}:glass`, view.kotako);
        drop(glass, dropped, from, to, share, seconds);
        dropped += 1;
      }
    }

    hide(bubbles, blown * BUBBLES_EACH);
    hide(glass, dropped);
    shoal?.moved();

    for (const id of headings.keys()) {
      if (!view.fish.some((fish) => fish.id === id)) {
        headings.delete(id);
      }
    }

    return ridden;
  };

  return {
    dispose: () => {
      shoal?.mesh.geometry.dispose();
      bubbleMaterial.dispose();
      glassMaterial.dispose();
      markMaterial.dispose();
    },
    group,
    update,
  };
};
