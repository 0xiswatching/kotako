import type { Point } from "../../world/map.ts";
import { hashUnit } from "../../world/random.ts";
import { NEST, PATCH, POOL } from "./island.ts";
import { TAU } from "./maths.ts";
import { LEAF, LEAF_DARK, blend } from "./palette.ts";
import { agave, leafy, tree } from "./props.ts";
import { onGround } from "./site.ts";
import type { Site } from "./site.ts";

/**
 * What grows on the island: the trees, which all lean, the tufts beside the
 * things that are built, and the bed of leaves at the Leafy Patch.
 */

export interface Planted extends Point {
  /** How tall it is, in metres. */
  height: number;
  /** What it leans towards, on the map. */
  towards: Point;
  /** How far it leans, as an angle. */
  lean: number;
}

const SEA_SOUTH: Point = { x: 520, y: 900 };
const SEA_EAST: Point = { x: 1200, y: 380 };
const SEA_WEST: Point = { x: -200, y: 380 };
const SEA_NORTH: Point = { x: 520, y: -300 };

/** Every tree on the island. None stands on a track. */
export const TREES: readonly Planted[] = [
  // The Hollow: a ring of them, leaning in over the nest.
  { height: 5.4, lean: 0.34, towards: NEST, x: 168, y: 276 },
  { height: 4.8, lean: 0.3, towards: NEST, x: 176, y: 322 },
  { height: 5.8, lean: 0.28, towards: NEST, x: 204, y: 266 },
  { height: 6.2, lean: 0.24, towards: NEST, x: 150, y: 300 },
  { height: 4.4, lean: 0.3, towards: NEST, x: 236, y: 330 },
  // The Leafy Patch.
  { height: 4.6, lean: 0.26, towards: PATCH, x: 334, y: 162 },
  { height: 5.2, lean: 0.22, towards: SEA_NORTH, x: 424, y: 158 },
  // The Lookout: one, bent by the wind.
  { height: 4.2, lean: 0.42, towards: SEA_EAST, x: 545, y: 110 },
  // The Shed.
  { height: 5.6, lean: 0.3, towards: SEA_NORTH, x: 772, y: 238 },
  { height: 4.4, lean: 0.26, towards: SEA_EAST, x: 746, y: 214 },
  // The Milk Bar.
  { height: 5.4, lean: 0.26, towards: SEA_EAST, x: 846, y: 374 },
  { height: 4.6, lean: 0.3, towards: SEA_SOUTH, x: 806, y: 452 },
  // The Jetty.
  { height: 5.2, lean: 0.34, towards: SEA_SOUTH, x: 796, y: 598 },
  { height: 4.4, lean: 0.3, towards: SEA_EAST, x: 882, y: 512 },
  // The Cove.
  { height: 5, lean: 0.32, towards: SEA_SOUTH, x: 232, y: 504 },
  { height: 4.6, lean: 0.3, towards: SEA_SOUTH, x: 366, y: 508 },
  // The Soak.
  { height: 5.2, lean: 0.3, towards: POOL, x: 558, y: 446 },
  { height: 4.4, lean: 0.34, towards: POOL, x: 470, y: 452 },
  // Along the shore and across the middle.
  { height: 4.8, lean: 0.3, towards: SEA_WEST, x: 130, y: 390 },
  { height: 5.2, lean: 0.26, towards: SEA_WEST, x: 150, y: 480 },
  { height: 4.6, lean: 0.3, towards: SEA_SOUTH, x: 430, y: 612 },
  { height: 5, lean: 0.28, towards: SEA_SOUTH, x: 566, y: 622 },
  { height: 4.4, lean: 0.32, towards: SEA_SOUTH, x: 712, y: 616 },
  { height: 4.8, lean: 0.3, towards: SEA_EAST, x: 858, y: 300 },
  { height: 4.2, lean: 0.34, towards: SEA_EAST, x: 790, y: 168 },
  { height: 4.6, lean: 0.3, towards: SEA_NORTH, x: 700, y: 82 },
  { height: 4.4, lean: 0.3, towards: SEA_NORTH, x: 452, y: 104 },
  { height: 5, lean: 0.26, towards: SEA_NORTH, x: 326, y: 138 },
  { height: 5.4, lean: 0.28, towards: SEA_WEST, x: 196, y: 204 },
  { height: 4.6, lean: 0.3, towards: SEA_SOUTH, x: 560, y: 520 },
  { height: 5, lean: 0.24, towards: SEA_WEST, x: 330, y: 360 },
  { height: 4.4, lean: 0.3, towards: SEA_EAST, x: 690, y: 480 },
  { height: 4.8, lean: 0.28, towards: SEA_WEST, x: 300, y: 430 },
];

/** The trees are drawn this much smaller than they are listed. */
const SCALE = 0.82;

const plantTrees = (site: Site): void => {
  for (const [index, planted] of TREES.entries()) {
    tree(site.solid, onGround(site, planted), {
      height: planted.height * SCALE,
      lean: planted.lean,
      seed: index * 17 + 3,
      towards: Math.atan2(
        planted.towards.y - planted.y,
        planted.towards.x - planted.x
      ),
    });
    // Most trees have a tuft or two at their foot.
    const tufts = Math.floor(hashUnit(index, 77) * 2.6);
    for (let tuft = 0; tuft < tufts; tuft += 1) {
      const round = hashUnit(index, 80 + tuft) * TAU;
      const out = 5 + hashUnit(index, 90 + tuft) * 6;
      agave(
        site.solid,
        onGround(site, {
          x: planted.x + Math.cos(round) * out,
          y: planted.y + Math.sin(round) * out,
        }),
        0.45 + hashUnit(index, 95 + tuft) * 0.4,
        index * 7 + tuft
      );
    }
  }
};

/** How many plants grow in the Leafy Patch. */
const PATCH_PLANTS = 54;

const plantPatch = (site: Site): void => {
  for (let index = 0; index < PATCH_PLANTS; index += 1) {
    const roll = (turn: number): number => hashUnit(index + 301, turn);
    const round = roll(1) * TAU;
    const out = Math.sqrt(roll(2)) * 0.96;
    leafy(
      site.solid,
      onGround(site, {
        x: PATCH.x + Math.cos(round) * out * PATCH.radiusX,
        y: PATCH.y + Math.sin(round) * out * PATCH.radiusY,
      }),
      0.3 + roll(3) * 0.3,
      index + 40,
      blend(LEAF_DARK, LEAF, roll(4))
    );
  }
};

/** Plants everything that grows. */
export const plant = (site: Site): void => {
  plantTrees(site);
  plantPatch(site);
};
