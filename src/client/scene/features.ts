import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshLambertMaterial,
} from "three";
import type { Object3D } from "three";

import { MOUTH_HALF, lipsAt } from "./face.ts";
import type { Drawn, EyeDrawn, MouthDrawn } from "./face.ts";
import type { Vec } from "./kit.ts";
import { clamp, mix } from "./maths.ts";
import type { Rgb } from "./palette.ts";
import {
  BLUSH,
  CATCHLIGHT,
  EYE,
  EYE_WHITE,
  LID,
  MOUTH,
  TONGUE,
} from "./palette.ts";

/**
 * The features of Kotako's face, on the front of its mantle. They are those
 * of a soft toy and not of an animal: two big dark eyes set flat into the
 * skin with a light in each, lids that are no more than the skin closing
 * over them, a small mouth, a tongue, and a pink cheek under each eye. They
 * are built once, and moved each frame to the face `face.ts` works out.
 */

/**
 * Where an eye is on the mantle, how far round it is turned to lie on the
 * flat of the mantle there, and how big it is. The other is across from it.
 */
export const EYE_AT: Vec = [0.297, 0.205, 0.154];
export const EYE_TURNED = 0.42;
export const EYE_RADIUS = 0.1;

/** How far the middle of an eye stands out of the skin it is set in. */
const EYE_DEEP = 0.03;

/** How deep the pale of an eye is, beside the eye: it lies under the dark. */
const WHITE_DEEP = 0.6;

/** How much of an eye is dark at its usual size, and how much prouder. */
const DARK_FILLS = 0.92;
const DARK_PROUD = 1.14;

/** How far the dark of an eye can be moved off its middle, beside the room it has. */
const DARK_MOVES = 0.85;
const DARK_LEAST = 0.03;

/** The two lights in an eye: how big, and where on the dark of it. */
const LIGHTS: readonly (readonly [size: number, up: number, across: number])[] =
  [
    [0.3, 0.34, 0.3],
    [0.13, -0.3, -0.26],
  ];

const LIGHT_THICK = 0.003;
const LIGHT_GLOWS = 0.35;

/**
 * A lid is the skin over the eye, drawn as a sheet from the edge of the eye
 * to wherever the lid has got to. This is how many lengths it is drawn in
 * across the eye and how many up it, how much bigger round than the eye it
 * is, and how much prouder.
 */
const LID_LENGTHS = 12;
const LID_ROWS = 5;
export const LID_OVER = 1.06;
const LID_PROUD = 1.45;

/**
 * Where the lids of a shut eye meet, beside the eye's size: along a line
 * that hangs this far below the middle of the eye, with its ends this much
 * higher than its middle. An eye shut from below meets along the same line
 * turned over, which is an arch.
 */
export const LID_SHUT_AT = -0.42;
const LID_BOWS = 0.5;

/**
 * The line a shut eye is drawn as: how open the eye is when it begins to
 * show, half how thick it gets beside the eye's size, and how much prouder
 * than the lid it is.
 */
export const LINE_FROM = 0.35;
const LINE_HALF = 0.1;
const LINE_PROUD = 1.12;

/** How far one end of a lid is dropped to tilt it, beside the eye's size. */
const LID_TILTS = 0.22;

/** Where the middle of the mouth is, and how the mantle falls away from it. */
const MOUTH_AT: Vec = [0.352, 0.125, 0];
const MANTLE_LEANS = 0.4;
const MANTLE_ROUNDS = 0.32;

/** How far to each side of its middle the front of the mantle is rounded off. */
const MANTLE_RIDGE = 0.03;

/** How many lengths the mouth is drawn in from corner to corner. */
const MOUTH_LENGTHS = 12;

/** How big the tongue is, how far it hangs out, and how far a smirk takes it. */
const TONGUE_RADIUS = 0.026;
const TONGUE_HANGS = 0.026;
const TONGUE_ASIDE = 0.022;

/** The narrowest a mouth is taken to be, to find where its tongue goes. */
const NARROWEST = 0.2;

/**
 * Where a cheek is, under the outer corner of an eye, how far across its
 * pink gets, and how high and how thick it is beside that.
 */
const CHEEK_AT: Vec = [0.236, 0.076, 0.198];
const CHEEK_RADIUS = 0.066;
const CHEEK_HIGH = 0.5;
const CHEEK_THIN = 0.16;

/** How far a cheek is tipped back, to lie on a mantle that leans out above it. */
const CHEEK_LEANS = -0.4;
const CHEEK_GLOWS = 0.35;

/** How big the pink of a cheek is when it has only just come, beside its most. */
const CHEEK_LEAST = 0.55;

/** Below this much of either, a tongue or a blush is not drawn at all. */
const BARELY = 0.04;

const plain = (colour: Rgb): MeshLambertMaterial => {
  const material = new MeshLambertMaterial({ color: 0xff_ff_ff });
  material.color.setRGB(...colour);

  return material;
};

/** A round thing flattened onto the skin: so far across, and so far proud. */
const button = (colour: Rgb, detail: number): Mesh =>
  new Mesh(new IcosahedronGeometry(1, detail), plain(colour));

/** How far a point of an eye's face stands out, on a dome so big and so deep. */
const domeAt = (up: number, across: number, reach: number): number =>
  Math.sqrt(Math.max(0, 1 - (up * up + across * across) / (reach * reach)));

/**
 * A sheet whose corners are set each frame: so many lengths along it and so
 * many across, with every corner facing straight out and all of one colour.
 * Its corners are numbered along each row in turn.
 */
const createSheet = (
  [lengths, rows]: readonly [number, number],
  material: MeshLambertMaterial,
  colour: Rgb | null
): Mesh => {
  const across = rows + 1;
  const corners = (lengths + 1) * across;
  const geometry = new BufferGeometry();
  const index: number[] = [];

  for (let length = 0; length < lengths; length += 1) {
    for (let row = 0; row < rows; row += 1) {
      const at = length * across + row;
      index.push(at, at + 1, at + across, at + across, at + 1, at + across + 1);
    }
  }

  geometry.setIndex(index);

  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(corners * 3), 3)
  );

  // It is lit as what it lies on is, whichever way the sheet bends.
  geometry.setAttribute(
    "normal",
    new BufferAttribute(
      Float32Array.from({ length: corners * 3 }, (_, at) =>
        at % 3 === 0 ? 1 : 0
      ),
      3
    )
  );

  if (colour) {
    geometry.setAttribute(
      "color",
      new BufferAttribute(
        Float32Array.from(
          { length: corners * 3 },
          (_, at) => colour[at % 3] ?? 0
        ),
        3
      )
    );
  }

  const sheet = new Mesh(geometry, material);
  // Its corners move every frame, so where it is is never worked out.
  sheet.frustumCulled = false;

  return sheet;
};

interface Eye {
  side: number;
  whole: Group;
  /** The dark of the eye and the lights in it, which move about together. */
  gaze: Group;
  dark: Mesh;
  lights: Mesh[];
  upper: Mesh;
  lower: Mesh;
  /** The dark line the eye is drawn as when it is shut. */
  line: Mesh;
}

const createEye = (side: number, skin: MeshLambertMaterial): Eye => {
  const whole = new Group();
  whole.name = "eye";
  whole.position.set(EYE_AT[0], EYE_AT[1], EYE_AT[2] * side);
  // Turned to lie flat on the mantle, looking straight out along its own x.
  whole.rotation.y = -EYE_TURNED * side;

  const white = button(EYE_WHITE, 3);
  white.scale.set(EYE_DEEP * WHITE_DEEP, EYE_RADIUS, EYE_RADIUS);

  const gaze = new Group();
  gaze.name = "gaze";
  const dark = button(EYE, 3);
  dark.name = "dark";

  const lights = LIGHTS.map(() => {
    // Lit like the rest of the eye, with a little light of its own, so that
    // it dims by night and does not go out.
    const light = button(CATCHLIGHT, 2);

    if (light.material instanceof MeshLambertMaterial) {
      light.material.emissive.setRGB(...CATCHLIGHT);
      light.material.emissiveIntensity = LIGHT_GLOWS;
    }

    return light;
  });

  gaze.add(dark, ...lights);

  const upper = createSheet([LID_LENGTHS, LID_ROWS], skin, LID);
  upper.name = "lid";
  const lower = createSheet([LID_LENGTHS, LID_ROWS], skin, LID);
  lower.name = "lower lid";
  const line = createSheet([LID_LENGTHS, 1], plain(EYE), null);
  line.name = "line";
  whole.add(white, gaze, upper, lower, line);

  return { dark, gaze, lights, line, lower, side, upper, whole };
};

/** How far out of the eye's own flat a point of a lid is. */
const lidOut = (up: number, across: number): number =>
  EYE_DEEP * LID_PROUD * domeAt(up, across, EYE_RADIUS * LID_OVER * 1.02);

/**
 * Lays a sheet over the eye: at each step across it, from one height to
 * another, both beside the eye's size and neither past the rim of the eye.
 */
const laySheet = (
  sheet: Mesh,
  proud: number,
  spanAt: (along: number) => readonly [from: number, to: number]
): void => {
  const corners = sheet.geometry.getAttribute("position");
  const reach = EYE_RADIUS * LID_OVER;
  const rows = corners.count / (LID_LENGTHS + 1) - 1;

  for (let step = 0; step <= LID_LENGTHS; step += 1) {
    // The steps are even round the rim and not across the eye, so that the
    // sheet's own outline is as round as the eye's.
    const along = -Math.cos((step / LID_LENGTHS) * Math.PI);
    const across = along * reach;
    const rim = Math.sqrt(Math.max(0, 1 - along * along)) * reach;
    const [from, to] = spanAt(along);

    for (let row = 0; row <= rows; row += 1) {
      const up = clamp(mix(from, to, row / rows) * EYE_RADIUS, -rim, rim);

      corners.setXYZ(
        step * (rows + 1) + row,
        lidOut(up, across) * proud,
        up,
        across
      );
    }
  }

  corners.needsUpdate = true;
};

const holdEye = (eye: Eye, drawn: EyeDrawn, shut: number): void => {
  const { side } = eye;
  const fills = clamp(DARK_FILLS * drawn.pupil, 0.2, 1);
  const across = EYE_RADIUS * fills;
  const room = EYE_RADIUS * ((1 - fills) * DARK_MOVES + DARK_LEAST);

  eye.whole.scale.setScalar(drawn.size);
  // A smaller dark is a shallower one, so that it never stands out as a bead.
  const proud = EYE_DEEP * DARK_PROUD * fills;

  eye.dark.scale.set(proud, across, across);
  // Both eyes are moved the same way across the face to look to one side.
  eye.gaze.position.set(0, drawn.upward * room, -side * drawn.inward * room);

  for (const [index, light] of eye.lights.entries()) {
    const [size = 0, up = 0, aside = 0] = LIGHTS[index] ?? [];

    light.scale.set(LIGHT_THICK, across * size, across * size);

    light.position.set(
      proud * domeAt(up, aside, 1),
      across * up,
      across * aside
    );
  }

  const open = clamp(drawn.open * shut, 0, 1);

  // Where the lids meet when the eye is shut: a line that hangs in its
  // middle when it is shut from above, and an arch when it is shut from
  // below.
  const meetAt = (along: number): number =>
    (LID_SHUT_AT + LID_BOWS * along * along) * (1 - 2 * drawn.cheer);

  const upperAt = (along: number): number =>
    mix(meetAt(along), LID_OVER, open) + drawn.slant * LID_TILTS * side * along;

  // A shut eye is a soft dark line where its lids meet, thinner at its
  // ends. As it shuts the lower lid comes up to the line, so that nothing
  // of the eye is left showing under it.
  const closing = clamp(1 - open / LINE_FROM, 0, 1);
  const thick = LINE_HALF * closing;

  laySheet(eye.upper, 1, (along) => [upperAt(along), LID_OVER]);

  laySheet(eye.lower, 1, (along) => [
    -LID_OVER,
    mix(-LID_OVER, meetAt(along), Math.max(drawn.cheer, closing)),
  ]);

  eye.line.visible = thick > 0;

  laySheet(eye.line, LINE_PROUD, (along) => {
    const half = thick * Math.sqrt(Math.max(0, 1 - along * along));

    return [upperAt(along) - half, upperAt(along) + half];
  });
};

/** How far out the mantle is at a point of the face, beside the mouth's middle. */
const outAt = (across: number, up: number): number =>
  MOUTH_AT[0] +
  up * MANTLE_LEANS -
  (Math.hypot(across, MANTLE_RIDGE) - MANTLE_RIDGE) * MANTLE_ROUNDS;

const holdMouth = (mouth: Mesh, drawn: MouthDrawn): void => {
  const corners = mouth.geometry.getAttribute("position");

  for (let step = 0; step <= MOUTH_LENGTHS; step += 1) {
    const lips = lipsAt(drawn, (step / MOUTH_LENGTHS) * 2 - 1);

    for (const [lip, up] of [lips.upper, lips.lower].entries()) {
      corners.setXYZ(
        step * 2 + lip,
        outAt(lips.across, up),
        MOUTH_AT[1] + up,
        lips.across
      );
    }
  }

  corners.needsUpdate = true;
};

const holdTongue = (tongue: Mesh, drawn: MouthDrawn): void => {
  const aside = drawn.smirk * TONGUE_ASIDE;

  const lips = lipsAt(
    drawn,
    aside / (MOUTH_HALF * Math.max(NARROWEST, drawn.broad))
  );

  const down = lips.lower - TONGUE_HANGS * drawn.tongue * 0.5;

  tongue.visible = drawn.tongue > BARELY;

  tongue.position.set(
    outAt(lips.across, down) + 0.004,
    MOUTH_AT[1] + down,
    lips.across
  );

  tongue.scale.set(
    TONGUE_RADIUS * 0.3,
    TONGUE_RADIUS * (0.55 + 0.75 * drawn.tongue),
    TONGUE_RADIUS * 0.85
  );
};

const createCheek = (side: number): Mesh => {
  const cheek = button(BLUSH, 2);
  cheek.name = "cheek";

  // It lies tipped away from the sun, so it has a little light of its own
  // to stay pink by.
  if (cheek.material instanceof MeshLambertMaterial) {
    cheek.material.emissive.setRGB(...BLUSH);
    cheek.material.emissiveIntensity = CHEEK_GLOWS;
  }

  cheek.position.set(CHEEK_AT[0], CHEEK_AT[1], CHEEK_AT[2] * side);
  cheek.rotation.set(
    0,
    -Math.atan2(CHEEK_AT[2] * side, CHEEK_AT[0]),
    CHEEK_LEANS
  );

  return cheek;
};

export interface Features {
  /** Everything of the face, to be put on the mantle. */
  parts: Object3D[];
  /**
   * Holds the face as it is drawn at a moment. `shut` is how far a blink or
   * sleep has the eyes open, from 0 to 1, whatever the face.
   */
  hold: (drawn: Drawn, shut: number) => void;
}

/** Builds the face. The lids are drawn in `skin`, as the mantle is. */
export const createFeatures = (skin: MeshLambertMaterial): Features => {
  const eyes = [-1, 1].map((side) => createEye(side, skin));
  const lips = plain(MOUTH);
  lips.side = DoubleSide;
  const mouth = createSheet([MOUTH_LENGTHS, 1], lips, null);
  mouth.name = "mouth";
  const tongue = button(TONGUE, 2);
  tongue.name = "tongue";
  const cheeks = [-1, 1].map((side) => createCheek(side));

  const hold = (drawn: Drawn, shut: number): void => {
    for (const [index, eye] of eyes.entries()) {
      holdEye(eye, drawn.eyes[index === 0 ? 0 : 1], shut);
    }

    holdMouth(mouth, drawn.mouth);
    holdTongue(tongue, drawn.mouth);

    for (const cheek of cheeks) {
      const pink = CHEEK_LEAST + (1 - CHEEK_LEAST) * drawn.blush;

      cheek.visible = drawn.blush > BARELY;

      cheek.scale.set(
        CHEEK_RADIUS * CHEEK_THIN,
        CHEEK_RADIUS * CHEEK_HIGH * pink,
        CHEEK_RADIUS * pink
      );
    }
  };

  return {
    hold,
    parts: [...eyes.map((eye) => eye.whole), mouth, tongue, ...cheeks],
  };
};
