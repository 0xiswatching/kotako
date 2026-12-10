import { Mesh, Vector3 } from "three";
import type { Object3D } from "three";

import {
  EYE_RADIUS,
  LID_OVER,
  LID_SHUT_AT,
} from "../../../src/client/scene/features.ts";

/** Read from Kotako's eyes as they are drawn, for the tests of them. */

/** The corners of a sheet, wherever they have been put. */
export const cornersOf = (sheet: Object3D | undefined): Vector3[] => {
  if (!(sheet instanceof Mesh)) {
    return [];
  }

  const corners = sheet.geometry.getAttribute("position");

  return Array.from({ length: corners.count }, (_, index) =>
    new Vector3().fromBufferAttribute(corners, index)
  );
};

/** How far across the eye a corner counts as being in the middle of it. */
const MIDDLE = 1e-9;

/** A sheet's corners are kept less exactly than they are worked out. */
const KEPT = 1e6;
const kept = (value: number): number => Math.round(value * KEPT) / KEPT;

/**
 * How high a sheet over an eye reaches at one place across it, beside the
 * eye's size: its lowest corner there, and its highest. `across` is 0 for
 * the middle of the eye, and the corners nearest it are the ones read.
 */
export const spanAt = (sheet: Object3D | undefined, across = 0) => {
  const corners = cornersOf(sheet);

  const nearest = Math.min(
    ...corners.map((corner) => Math.abs(corner.z / EYE_RADIUS - across))
  );

  const heights: number[] = [];

  for (const corner of corners) {
    if (Math.abs(corner.z / EYE_RADIUS - across) <= nearest + MIDDLE) {
      heights.push(corner.y / EYE_RADIUS);
    }
  }

  return { from: kept(Math.min(...heights)), to: kept(Math.max(...heights)) };
};

/**
 * How far open an eye is drawn, from 0 to 1, by where the edge of its upper
 * lid is in the middle. It holds for an eye that is shut from above.
 */
export const openOf = (lid: Object3D | undefined): number =>
  kept((spanAt(lid).from - LID_SHUT_AT) / (LID_OVER - LID_SHUT_AT));
