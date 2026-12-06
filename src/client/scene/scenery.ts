import type { BufferGeometry } from "three";

import { buildCafe } from "./cafe.ts";
import { furnish } from "./furnishings.ts";
import type { Ground } from "./ground.ts";
import { growingGeometry } from "./growth.ts";
import { buildJetty } from "./jetty.ts";
import { toGeometry } from "./kit.ts";
import type { Vec } from "./kit.ts";
import { tendPatch } from "./leafy-patch.ts";
import { tendOrchard } from "./orchard.ts";
import { fillIn, plant } from "./planting.ts";
import { layRockPools } from "./rock-pools.ts";
import { raiseShelter } from "./shelter.ts";
import { layStone } from "./shoreline.ts";
import { createSite } from "./site.ts";
import { setOut } from "./things.ts";
import { buildWorkshop } from "./workshop.ts";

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

export const buildScenery = (ground: Ground): Scenery => {
  const site = createSite(ground);
  layStone(site);
  plant(site);
  tendPatch(site);
  buildJetty(site);
  buildWorkshop(site);
  buildCafe(site);
  furnish(site);
  raiseShelter(site);
  setOut(site);
  layRockPools(site);
  tendOrchard(site);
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
