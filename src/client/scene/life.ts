import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  Sprite,
  SpriteMaterial,
} from "three";
import type { Material } from "three";

import type { GiftOnMap } from "../../world/gifts.ts";
import { PLACES } from "../../world/map.ts";
import { hashUnit } from "../../world/random.ts";
import type { Weather } from "../../world/weather.ts";
import { buildFerry } from "./ferry.ts";
import type { Ferry } from "./ferry.ts";
import type { Ground } from "./ground.ts";
import { toGround } from "./island.ts";
import { beam, box, createShape, toGeometry, triangle } from "./kit.ts";
import type { Shape, Vec } from "./kit.ts";
import { GIFTS_AT, PAPER_BOAT_AT, RADIO_AT } from "./layout.ts";
import { TAU } from "./maths.ts";
import {
  PAPER,
  STONE_PALE,
  TERRACOTTA,
  TIMBER,
  blend,
  shade,
} from "./palette.ts";
import type { Rgb } from "./palette.ts";
import type { Staged } from "./staging.ts";

/**
 * The things on the island that come and go: the ferry, a paper boat on the
 * water, what visitors have left, the z's of a sleeper, the notes from the
 * radio, the rings round a paddler's feet, and the rain.
 */

export interface Living {
  /** The hour's weather. */
  weather: Weather;
  pikku: Staged;
  /** Where the ferry is and which way it points, or null when there is none. */
  ferry: Ferry | null;
  /** What visitors have left that is on the island now. */
  gifts: readonly GiftOnMap[];
}

export interface Life {
  group: Group;
  /**
   * Moves everything on. `around` is the spot the camera is looking at,
   * which the rain falls round.
   */
  update: (living: Living, seconds: number, around: Vec) => void;
}

const both = (into: Shape, a: Vec, b: Vec, c: Vec, colour: Rgb): void => {
  triangle(into, a, b, c, colour);
  triangle(into, a, c, b, shade(colour, 0.9));
};

/** A boat folded from a sheet of paper, bigger than a real one would be. */
const paperBoat = (): Shape => {
  const shape = createShape();
  const bow: Vec = [0.5, 0.24, 0];
  const stern: Vec = [-0.5, 0.24, 0];
  const keelFore: Vec = [0.22, -0.02, 0];
  const keelAft: Vec = [-0.22, -0.02, 0];
  const peak: Vec = [0, 0.5, 0];

  for (const side of [-1, 1]) {
    const rail: Vec = [0, 0.17, side * 0.2];
    both(shape, bow, rail, keelFore, PAPER);
    both(shape, rail, keelAft, keelFore, shade(PAPER, 0.95));
    both(shape, rail, stern, keelAft, PAPER);
    both(shape, [0.2, 0.15, 0], rail, peak, shade(PAPER, 0.97));
    both(shape, rail, [-0.2, 0.15, 0], peak, shade(PAPER, 0.92));
  }

  return shape;
};

/** How many of the things left at one place are drawn. */
const DRAWN_PER_PLACE = 3;

/** A note in its envelope, or a picture in its frame, on the ground. */
const giftShape = (
  into: Shape,
  gift: GiftOnMap,
  at: Vec,
  turn: number
): void => {
  const fade = gift.state === "kept" ? 0.45 : 0;
  const paper = blend(PAPER, STONE_PALE, fade);
  const trim = blend(TERRACOTTA, STONE_PALE, fade);
  const [x, y, z] = at;

  if (gift.kind === "note") {
    box(into, [x, y, z], [0.36, 0.035, 0.25], paper, turn);
    box(into, [x, y + 0.035, z], [0.09, 0.012, 0.09], trim, turn);

    return;
  }

  const lean: Vec = [
    x + Math.sin(turn) * 0.1,
    y + 0.3,
    z + Math.cos(turn) * 0.1,
  ];

  box(
    into,
    [x, y, z],
    [0.4, 0.34, 0.04],
    blend(TIMBER, STONE_PALE, fade),
    turn
  );
  box(
    into,
    [x - Math.sin(turn) * 0.022, y + 0.05, z - Math.cos(turn) * 0.022],
    [0.3, 0.24, 0.01],
    paper,
    turn
  );
  beam(into, [x, y + 0.3, z], [lean[0], y, lean[2] + 0.12], 0.03, trim);
};

/** The gifts as one shape, each lying near the place it was left at. */
const giftsShape = (ground: Ground, gifts: readonly GiftOnMap[]): Shape => {
  const shape = createShape();
  const drawn = new Map<string, number>();

  for (const gift of gifts) {
    const count = drawn.get(gift.place) ?? 0;
    drawn.set(gift.place, count + 1);

    if (count < DRAWN_PER_PLACE) {
      const base = GIFTS_AT[gift.place] ?? PLACES[gift.place];

      const spot = toGround({
        x: base.x + (count - 1) * 2.6,
        y: base.y + (count % 2) * 2.2,
      });

      giftShape(
        shape,
        gift,
        [spot.x, ground.heightAt(spot.x, spot.z), spot.z],
        hashUnit(count, 5) * 1.2 - 0.6
      );
    }
  }

  return shape;
};

const GLYPH_PX = 96;

/** The letters are the page's own, in its heaviest cut. */
const GLYPH_FONT = `800 ${GLYPH_PX * 0.8}px "Allo", sans-serif`;

/** A letter or a sign as a picture that always faces the camera. */
const glyphMaterial = (glyph: string): SpriteMaterial => {
  const canvas = document.createElement("canvas");
  canvas.width = GLYPH_PX;
  canvas.height = GLYPH_PX;
  const texture = new CanvasTexture(canvas);

  const draw = (): void => {
    const context = canvas.getContext("2d");

    if (context) {
      context.clearRect(0, 0, GLYPH_PX, GLYPH_PX);
      context.font = GLYPH_FONT;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillStyle = "#ffffff";
      context.fillText(glyph, GLYPH_PX / 2, GLYPH_PX / 2);
      texture.needsUpdate = true;
    }
  };

  draw();

  // The page's letters may not have arrived yet, and until they have it is
  // drawn in whatever the browser has to hand. It is drawn again once they do.
  const arrived = async (): Promise<void> => {
    await document.fonts.load(GLYPH_FONT);
    draw();
  };

  arrived().catch(() => {
    // Without them the letter stays as it was first drawn.
  });

  return new SpriteMaterial({
    // Drawn over everything: a letter half hidden behind a tree trunk reads
    // as a mistake, and these are a sign to the visitor more than a thing
    // in the world.
    depthTest: false,
    depthWrite: false,
    fog: false,
    map: texture,
    transparent: true,
  });
};

/** A place in the drawing order after everything else in the scene. */
const OVER_ALL = 1000;

/** How many letters drift up at once, and how long each takes. */
const FLOATING = 3;
const FLOAT_SECONDS = 2.6;

/** How many rings spread round a paddler, and how long each takes. */
const RIPPLES = 2;
const RIPPLE_SECONDS = 1.8;

/** How many streaks of rain there are, and the box they fall in, in metres. */
const STREAKS = 640;
const RAIN_REACH = 16;
const RAIN_HEIGHT = 11;
const RAIN_SPEED = 13;
const STREAK = 0.55;

const NAPPING: ReadonlySet<string> = new Set(["nap", "sleeping"]);

export const createLife = (ground: Ground, matte: Material): Life => {
  const group = new Group();

  const ferryShape = createShape();
  const ferryGlass = createShape();
  buildFerry(ferryShape, ferryGlass);
  const ferry = new Group();
  const hull = new Mesh(toGeometry(ferryShape), matte);
  hull.castShadow = true;
  ferry.add(hull, new Mesh(toGeometry(ferryGlass), matte));
  ferry.visible = false;

  const boat = new Mesh(toGeometry(paperBoat()), matte);
  boat.castShadow = true;
  const boatHome = toGround(PAPER_BOAT_AT);

  let giftsKey = "";
  const gifts = new Mesh(new BufferGeometry(), matte);
  gifts.castShadow = true;
  gifts.receiveShadow = true;

  const sleep = glyphMaterial("z");
  const tune = glyphMaterial("♪");

  const floating = Array.from({ length: FLOATING }, () => {
    const sprite = new Sprite(sleep);
    // After everything else, which is what lets it be seen through a tree.
    sprite.renderOrder = OVER_ALL;

    return sprite;
  });

  const ripples = Array.from({ length: RIPPLES }, () => {
    const ring = new Mesh(
      new RingGeometry(0.92, 1, 20),
      new MeshBasicMaterial({
        color: new Color(1, 1, 1),
        depthWrite: false,
        transparent: true,
      })
    );

    ring.rotation.x = -Math.PI / 2;

    return ring;
  });

  const drops = new Float32Array(STREAKS * 6);
  const rainGeometry = new BufferGeometry();
  rainGeometry.setAttribute("position", new BufferAttribute(drops, 3));

  const rain = new LineSegments(
    rainGeometry,
    new LineBasicMaterial({
      color: new Color(0.82, 0.88, 0.95),
      opacity: 0.55,
      transparent: true,
    })
  );

  rain.frustumCulled = false;

  group.add(ferry, boat, gifts, ...floating, ...ripples, rain);

  const moveFerry = (at: Ferry | null, seconds: number): void => {
    ferry.visible = at !== null;

    if (at) {
      const spot = toGround(at);
      ferry.position.set(spot.x, Math.sin(seconds * 1.3) * 0.04, spot.z);
      // The scene turns the other way round the upright from the map.
      ferry.rotation.y = -at.heading;
      ferry.rotation.z = Math.sin(seconds * 0.9) * 0.012;
    }
  };

  const moveBoat = (seconds: number): void => {
    boat.position.set(
      boatHome.x + Math.cos(seconds / 9) * 0.7,
      Math.sin(seconds * 1.7) * 0.02,
      boatHome.z + Math.sin(seconds / 7) * 0.5
    );
    boat.rotation.y = seconds / 11;
    boat.rotation.z = Math.sin(seconds * 1.1) * 0.05;
  };

  const layGifts = (left: readonly GiftOnMap[]): void => {
    const key = left.map((gift) => `${gift.id}:${gift.state}`).join(",");

    if (key !== giftsKey) {
      giftsKey = key;
      gifts.geometry.dispose();
      gifts.geometry = toGeometry(giftsShape(ground, left));
    }
  };

  /** Where letters drift up from, or null when there are none. */
  const sourceOf = (
    pikku: Staged
  ): { at: Vec; material: SpriteMaterial } | null => {
    const spot = toGround(pikku.at);
    const y = ground.standingAt(spot.x, spot.z);

    if (pikku.stance === "curled" && NAPPING.has(pikku.kind)) {
      return { at: [spot.x, y + 0.75, spot.z], material: sleep };
    }

    if (pikku.kind === "listen" && pikku.stance === "standing") {
      const radio = toGround(RADIO_AT);

      return {
        at: [radio.x, ground.heightAt(radio.x, radio.z) + 1.25, radio.z],
        material: tune,
      };
    }

    return null;
  };

  const floatGlyphs = (pikku: Staged, seconds: number): void => {
    const source = sourceOf(pikku);

    for (const [index, sprite] of floating.entries()) {
      sprite.visible = source !== null && seconds > 0;

      if (source) {
        const rise = (seconds / FLOAT_SECONDS + index / FLOATING) % 1;
        sprite.material = source.material;
        sprite.material.opacity = 1;
        sprite.position.set(
          source.at[0] + Math.sin(rise * TAU) * 0.08,
          source.at[1] + rise * 0.9,
          source.at[2] + rise * 0.25
        );
        const size = (0.16 + rise * 0.2) * Math.sin(rise * Math.PI) ** 0.35;
        sprite.scale.set(size, size, size);
      }
    }
  };

  const spreadRipples = (pikku: Staged, seconds: number): void => {
    const spot = toGround(pikku.at);

    const wading =
      seconds > 0 &&
      ground.heightAt(spot.x, spot.z) < -0.05 &&
      ground.standingAt(spot.x, spot.z) < 0;

    for (const [index, ring] of ripples.entries()) {
      ring.visible = wading;

      if (wading) {
        const spread = (seconds / RIPPLE_SECONDS + index / RIPPLES) % 1;
        const size = 0.5 + spread * 1.1;
        ring.position.set(spot.x, 0.02, spot.z);
        ring.scale.set(size, size, size);
        (ring.material as MeshBasicMaterial).opacity = (1 - spread) * 0.6;
      }
    }
  };

  const fall = (weather: Weather, seconds: number, around: Vec): void => {
    rain.visible = weather === "rain";

    if (!rain.visible) {
      return;
    }

    for (let index = 0; index < STREAKS; index += 1) {
      const x = around[0] + (hashUnit(index, 1) - 0.5) * 2 * RAIN_REACH;
      const z = around[2] + (hashUnit(index, 2) - 0.5) * 2 * RAIN_REACH;

      const drop =
        (hashUnit(index, 3) + (seconds * RAIN_SPEED) / RAIN_HEIGHT) % 1;

      const y = around[1] - 2 + (1 - drop) * RAIN_HEIGHT;
      drops.set([x, y, z, x + 0.06, y + STREAK, z], index * 6);
    }

    rainGeometry.getAttribute("position").needsUpdate = true;
  };

  // Stand everything where it starts.
  moveBoat(0);

  return {
    group,
    update: (living, seconds, around) => {
      moveFerry(living.ferry, seconds);
      moveBoat(seconds);
      layGifts(living.gifts);
      floatGlyphs(living.pikku, seconds);
      spreadRipples(living.pikku, seconds);
      fall(living.weather, seconds, around);
    },
  };
};
