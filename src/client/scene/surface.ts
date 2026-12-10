import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Mesh,
  ShaderMaterial,
} from "three";

import type { Point } from "../../world/map.ts";
import { TIDE_REACH, coveShare } from "./ground.ts";
import { COVE, toGround } from "./island.ts";
import { cardTime, smoothstep } from "./maths.ts";
import type { Rgb } from "./palette.ts";
import { SEA_SHALLOW } from "./palette.ts";

/**
 * The top of the water, where it is near enough to see: over the Shallows.
 * It is a thin sheet of facets that never stop moving, seen from beneath,
 * and it stands higher and lower with the tide. Everywhere else the reef is
 * too deep for the top of the water to be anything but the light.
 *
 * The sheet has soft edges: it is drawn in full over the sand of the
 * Shallows and thins away to nothing round it.
 */

/**
 * How high the top of the water stands over the Shallows with the tide at
 * its middle height, in metres. It is over the head of the camera wherever
 * Kotako stops there, at the lowest tide there is.
 */
export const SURFACE_MIDDLE = 3.2;

/** How high the top of the water stands at a tide, from -1 to 1, in metres. */
export const surfaceAt = (tide: number): number =>
  SURFACE_MIDDLE + tide * TIDE_REACH;

/** How much of a place has to be the Shallows's for any of the sheet to show. */
const SEEN_FROM = 0.08;
const SEEN_OVER = 0.6;

/** How much of the sheet is drawn over a point on the map, from 0 to 1. */
export const seenOver = (point: Point): number =>
  smoothstep((coveShare(point) - SEEN_FROM) / SEEN_OVER);

/** How far across each facet of the sheet is, in map units. */
const FACET = 6;

/** How far out from the middle of the Shallows the sheet is looked for. */
const OUT_EAST = 114;
const OUT_SOUTH = 108;

/** The middle of the sand under the sea, which lies south of what shows. */
const MIDDLE: Point = { x: COVE.x, y: COVE.y + 16 };

/** The sheet as it is built: its corners, and how much shows at each. */
export interface Sheet {
  positions: number[];
  shares: number[];
}

/** Where a corner of the sheet's grid is on the map. */
const corner = (column: number, row: number): Point => ({
  x: MIDDLE.x + column * FACET,
  y: MIDDLE.y + row * FACET,
});

/** Lays the sheet out flat, at no height, in facets. */
export const laySheet = (): Sheet => {
  const sheet: Sheet = { positions: [], shares: [] };

  for (let row = -OUT_SOUTH / FACET; row < OUT_SOUTH / FACET; row += 1) {
    for (
      let column = -OUT_EAST / FACET;
      column < OUT_EAST / FACET;
      column += 1
    ) {
      const corners = [
        corner(column, row),
        corner(column, row + 1),
        corner(column + 1, row + 1),
        corner(column + 1, row),
      ];

      const shares = corners.map((at) => seenOver(at));

      if (shares.some((share) => share > 0)) {
        // Two facets to a square, cut the other way in every other one.
        const cut =
          (column + row) % 2 === 0 ? [0, 1, 2, 0, 2, 3] : [0, 1, 3, 1, 2, 3];

        for (const index of cut) {
          const { x, z } = toGround(corners[index] ?? MIDDLE);
          sheet.positions.push(x, 0, z);
          sheet.shares.push(shares[index] ?? 0);
        }
      }
    }
  }

  return sheet;
};

/** How far a corner of the sheet rides up and down, in metres. */
const SWELL = 0.022;

/** How fast the sheet moves, as a share of the clock. */
const SPEED = 0.8;

/** How steep a facet has to lie towards the light to be at its brightest. */
const GLINT = 0.05;

/** How solid the sheet is drawn where it is dull, and where it glints. */
const DULL = 0.2;
const BRIGHT = 0.62;

const RIDING = `
  attribute float share;
  uniform float uTime;
  varying float vShare;
  varying vec3 vAt;
  void main() {
    vec4 at = modelMatrix * vec4(position, 1.0);
    at.y += ${SWELL.toFixed(3)} * (
      sin(at.x * 1.7 + uTime * 1.3) +
      sin(at.z * 2.3 - uTime * 1.1) +
      sin((at.x + at.z) * 0.9 + uTime * 0.7)
    );
    vAt = at.xyz;
    vShare = share;
    gl_Position = projectionMatrix * viewMatrix * at;
  }
`;

const GLINTING = `
  uniform vec3 uLight;
  uniform vec3 uWater;
  varying float vShare;
  varying vec3 vAt;
  void main() {
    // Each facet is flat, so which way it lies is read from its corners.
    vec3 facet = normalize(cross(dFdx(vAt), dFdy(vAt)));
    facet *= sign(facet.y + 0.0001);
    float glint = smoothstep(0.0, ${GLINT.toFixed(3)}, dot(facet.xz, vec2(0.8, 0.6)));
    vec3 colour = mix(uWater, vec3(1.0), glint * 0.85) * uLight;
    float solid = mix(${DULL.toFixed(2)}, ${BRIGHT.toFixed(2)}, glint);
    gl_FragColor = vec4(colour, vShare * solid);
    #include <colorspace_fragment>
  }
`;

/** What the sheet is told each frame. */
export interface Water {
  /** How high the tide is, from -1 at the lowest there is to 1 at the highest. */
  tide: number;
  /** The clock that moves it. Held still, the sheet is still. */
  seconds: number;
  /** How bright the day is, as it colours what is not lit as the rest is. */
  light: Rgb;
}

export interface Surface {
  mesh: Mesh<BufferGeometry, ShaderMaterial>;
  update: (water: Water) => void;
}

/** After what is solid, and before the fish, which are drawn over the sea. */
const DRAWN_AT = 1;

export const createSurface = (): Surface => {
  const sheet = laySheet();
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(sheet.positions), 3)
  );
  geometry.setAttribute(
    "share",
    new BufferAttribute(new Float32Array(sheet.shares), 1)
  );

  const told = {
    uLight: { value: new Color(1, 1, 1) },
    uTime: { value: 0 },
    uWater: { value: new Color(...SEA_SHALLOW) },
  };

  const mesh = new Mesh(
    geometry,
    new ShaderMaterial({
      depthWrite: false,
      fragmentShader: GLINTING,
      side: DoubleSide,
      transparent: true,
      uniforms: told,
      vertexShader: RIDING,
    })
  );

  mesh.renderOrder = DRAWN_AT;
  mesh.position.y = surfaceAt(0);

  return {
    mesh,
    update: ({ light, seconds, tide }) => {
      mesh.position.y = surfaceAt(tide);
      told.uLight.value.setRGB(...light);
      told.uTime.value = cardTime(seconds) * SPEED;
    },
  };
};
