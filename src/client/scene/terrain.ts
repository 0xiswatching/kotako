import type { BufferGeometry } from "three";

import { hashUnit } from "../../world/random.ts";
import type { Ground } from "./ground.ts";
import { coveShare, nearestOnTracks, trackShare } from "./ground.ts";
import { toMap } from "./island.ts";
import { createShape, toGeometry, triangle } from "./kit.ts";
import type { Vec } from "./kit.ts";
import { smoothstep } from "./maths.ts";
import { lushAt, wetAt } from "./meadow.ts";
import type { Rgb } from "./palette.ts";
import {
  MEADOW,
  MEADOW_FRESH,
  SAND,
  SAND_WET,
  SEABED,
  SEABED_DEEP,
  STONE,
  STONE_FACE,
  TRACK,
  blend,
  vary,
} from "./palette.ts";

/** The ground's own colours: limestone, sand, a worn track, the seabed. */

/** How far above the sea the sand stays dark from the wash, in metres. */
const WASH = 0.22;

/** How deep the seabed has to be to lose its sandy colour, in metres. */
const SEABED_FADE = 3.4;

/** Facets steeper than this are bare rock face. 0 is flat and 1 is sheer. */
const FACE_FROM = 0.05;
const FACE_FULL = 0.35;

/** How steep a facet is, from 0 for level to 1 for a sheer face. */
const steepness = ([a, b, c]: readonly [Vec, Vec, Vec]): number => {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const length = Math.hypot(nx, ny, nz) || 1;

  return 1 - Math.abs(ny) / length;
};

const dryColour = (x: number, z: number, steep: number): Rgb => {
  const point = toMap(x, z);
  const worn = trackShare(nearestOnTracks(point).distance);
  const sandy = blend(STONE, SAND, coveShare(point));

  const face = blend(
    sandy,
    STONE_FACE,
    smoothstep((steep - FACE_FROM) / (FACE_FULL - FACE_FROM))
  );

  const bare = blend(face, TRACK, worn * 0.8);
  // Steep ground holds no soil, so grass colours only what is nearly level.
  const grown = lushAt(point) * (1 - smoothstep((steep - 0.08) / 0.2));

  return grown > 0
    ? blend(bare, blend(MEADOW, MEADOW_FRESH, wetAt(point)), grown * 0.9)
    : bare;
};

const colourOf = (corners: readonly [Vec, Vec, Vec], roll: number): Rgb => {
  const [a, b, c] = corners;
  const x = (a[0] + b[0] + c[0]) / 3;
  const y = (a[1] + b[1] + c[1]) / 3;
  const z = (a[2] + b[2] + c[2]) / 3;

  if (y < 0) {
    return vary(blend(SEABED, SEABED_DEEP, smoothstep(-y / SEABED_FADE)), roll);
  }

  const dry = dryColour(x, z, steepness(corners));

  return vary(blend(SAND_WET, dry, smoothstep(y / WASH)), roll, 0.06);
};

/** The island and the seabed around it, as one mesh. */
export const buildTerrain = (ground: Ground): BufferGeometry => {
  const shape = createShape();

  for (const [index, [a, b, c]] of ground.triangles.entries()) {
    const corners: readonly [Vec, Vec, Vec] = [
      [a.x, a.y, a.z],
      [b.x, b.y, b.z],
      [c.x, c.y, c.z],
    ];

    triangle(shape, ...corners, colourOf(corners, hashUnit(index, 11)));
  }

  return toGeometry(shape);
};
