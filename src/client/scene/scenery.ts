import type { BufferGeometry } from "three";

import type { Year } from "../../world/year.ts";
import { growAnemones } from "./anemones.ts";
import { tendGarden } from "./clam-garden.ts";
import { buildBed, ringPool } from "./furnishings.ts";
import type { Ground } from "./ground.ts";
import { growingGeometry } from "./growth.ts";
import { toGeometry } from "./kit.ts";
import type { Vec } from "./kit.ts";
import { fillIn, plant } from "./planting.ts";
import { raiseReef } from "./reef.ts";
import { layRockPools } from "./rock-pools.ts";
import { layStone } from "./shoreline.ts";
import { createSite } from "./site.ts";
import { buildSpur } from "./spur.ts";

/** Everything that stands on the island, ready to draw. */
export interface Scenery {
  /** All that is matte and stands still: stone, timber and tiles. */
  solid: BufferGeometry;
  /** All that grows, which moves in the wind. */
  growing: BufferGeometry;
  /**
   * How many of its corners are the trees and the rest that must be drawn.
   * After them come the shrubs, any share of which can be left out.
   */
  rooted: number;
  /** The glass of the lamps and the windows, which glows after dark. */
  glass: BufferGeometry;
  /** Where each lamp hangs. */
  lamps: readonly Vec[];
  /** What floats: the moored boat and the buoys. It goes up and down with the sea. */
  afloat: BufferGeometry;
  /** The lids over what floats, which the sea is not drawn through. */
  dry: BufferGeometry;
}

/**
 * Builds everything that stands on the reef, as it is at one time of the
 * year: how the anemones are held, what the sea grass bears and this year's
 * young clams are built in, so the scenery is built again when the year
 * moves on.
 */
export const buildScenery = (ground: Ground, year: Year): Scenery => {
  const site = createSite(ground, year);
  layStone(site);
  plant(site);
  growAnemones(site);
  tendGarden(site);
  buildSpur(site);
  buildBed(site);
  ringPool(site);
  raiseReef(site);
  layRockPools(site);
  const rooted = site.growing.sways.length;
  fillIn(site);

  return {
    afloat: toGeometry(site.afloat),
    dry: toGeometry(site.dry),
    glass: toGeometry(site.glass),
    growing: growingGeometry(site.growing),
    lamps: site.lamps,
    rooted,
    solid: toGeometry(site.solid),
  };
};
