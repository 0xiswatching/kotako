import {
  BufferGeometry,
  CanvasTexture,
  Group,
  Matrix4,
  Mesh,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
} from "three";
import type { Material } from "three";

import type { GiftOnMap } from "../../world/gifts.ts";
import { waitingIn } from "../../world/gifts.ts";
import { buildFerry } from "./ferry.ts";
import type { Ferry } from "./ferry.ts";
import type { Ground } from "./ground.ts";
import { toGround } from "./island.ts";
import { layKept } from "./kept.ts";
import { add, createForm, toGeometry } from "./kit.ts";
import type { Form, Vec } from "./kit.ts";
import { LETTERBOX_AT, RADIO_AT } from "./layout.ts";
import { LETTERBOX_TOP, letterboxForm } from "./letterbox.ts";
import { TAU } from "./maths.ts";
import type { Staged } from "./staging.ts";

/**
 * The things on the reef that come and go: the turtle, what visitors have
 * left, the z's of a sleeper and the notes from the radio.
 */

export interface Living {
  kotako: Staged;
  /** Where the ferry is and which way it points, or null when there is none. */
  ferry: Ferry | null;
  /** What visitors have left that is on the island now. */
  gifts: readonly GiftOnMap[];
}

export interface Life {
  group: Group;
  /** Moves everything on. */
  update: (living: Living, seconds: number) => void;
}

interface Stood {
  at: Vec;
  /** How far round the upright it is turned. */
  turn: number;
}

/** Where the letterbox stands on the ground, and which way it is turned. */
const letterboxOn = (ground: Ground): Stood => {
  const { at, facing } = LETTERBOX_AT;
  const spot = toGround(at);
  const towards = toGround(facing);

  return {
    at: [spot.x, ground.heightAt(spot.x, spot.z), spot.z],
    // A turn of nothing has its mouth towards +z.
    turn: Math.atan2(towards.x - spot.x, towards.z - spot.z),
  };
};

/**
 * The gifts as one form: the letterbox with what is waiting in it, and what
 * Kotako kept lying near the place it was found at.
 */
const giftsForm = (ground: Ground, gifts: readonly GiftOnMap[]): Form => {
  const form = createForm();
  const stood = letterboxOn(ground);

  add(
    form,
    letterboxForm(waitingIn(gifts)),
    new Matrix4().makeRotationY(stood.turn).setPosition(...stood.at)
  );
  layKept(form, ground, gifts);

  return form;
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

/** How big the tag over the letterbox is drawn, in pixels, and in metres. */
const TAG_PX = 128;
const TAG_SIZE = 0.4;

/** How far over the top of the letterbox the middle of the tag floats. */
const TAG_OVER = 0.42;

/** The interface's paper and ink, which the tag is cut from. */
const TAG_PAPER = "#f8e2bb";
const TAG_INK = "#482434";
const TAG_SHADOW = "rgb(72 36 52 / 0.28)";

/** One figure fills the tag, and two have to be smaller to fit. */
const tagFont = (figures: number): string =>
  `800 ${TAG_PX * (figures > 1 ? 0.5 : 0.64)}px "Allo", sans-serif`;

interface Tag {
  sprite: Sprite;
  /** Shows how many things are in the letterbox, and nothing for none. */
  show: (count: number) => void;
}

/**
 * A round paper tag with a number on it, which always faces the camera: how
 * many things are waiting in the letterbox. It is a sign to the visitor, so
 * like the letters that drift up it is drawn over everything.
 */
const createTag = (): Tag => {
  const canvas = document.createElement("canvas");
  canvas.width = TAG_PX;
  canvas.height = TAG_PX;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  let shown = 0;

  const draw = (): void => {
    const context = canvas.getContext("2d");

    if (!context) {
      return;
    }

    const middle = TAG_PX / 2;
    const written = String(shown);
    context.clearRect(0, 0, TAG_PX, TAG_PX);
    context.fillStyle = TAG_SHADOW;
    context.beginPath();
    context.arc(middle, middle + 5, middle - 8, 0, TAU);
    context.fill();
    context.fillStyle = TAG_PAPER;
    context.beginPath();
    context.arc(middle, middle - 2, middle - 8, 0, TAU);
    context.fill();
    context.font = tagFont(written.length);
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = TAG_INK;
    context.fillText(written, middle, middle + 2);
    texture.needsUpdate = true;
  };

  // As with the letters, it is drawn again once the page's own have arrived.
  const arrived = async (): Promise<void> => {
    await document.fonts.load(tagFont(1));
    draw();
  };

  arrived().catch(() => {
    // Without them the number stays as it was first drawn.
  });

  const sprite = new Sprite(
    new SpriteMaterial({
      depthTest: false,
      depthWrite: false,
      fog: false,
      map: texture,
      toneMapped: false,
      transparent: true,
    })
  );

  sprite.renderOrder = OVER_ALL;
  sprite.scale.set(TAG_SIZE, TAG_SIZE, TAG_SIZE);
  sprite.visible = false;

  return {
    show: (count) => {
      sprite.visible = count > 0;

      if (count > 0 && count !== shown) {
        shown = count;
        draw();
      }
    },
    sprite,
  };
};

/** How many letters drift up at once, and how long each takes. */
const FLOATING = 3;
const FLOAT_SECONDS = 2.6;

const NAPPING: ReadonlySet<string> = new Set(["nap", "sleeping"]);

export const createLife = (ground: Ground, matte: Material): Life => {
  const group = new Group();

  const ferryForm = createForm();
  const ferryGlass = createForm();
  buildFerry(ferryForm, ferryGlass);
  const ferry = new Group();
  const hull = new Mesh(toGeometry(ferryForm), matte);
  hull.castShadow = true;
  ferry.add(hull, new Mesh(toGeometry(ferryGlass), matte));
  ferry.visible = false;

  // The letterbox is there with nothing left at all, so it is built the
  // first time round whatever there is.
  let giftsKey: string | null = null;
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

  const tag = createTag();
  const stood = letterboxOn(ground);
  tag.sprite.position.set(
    stood.at[0],
    stood.at[1] + LETTERBOX_TOP + TAG_OVER,
    stood.at[2]
  );

  group.add(ferry, gifts, tag.sprite, ...floating);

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

  const layGifts = (left: readonly GiftOnMap[]): void => {
    const key = left.map((gift) => `${gift.id}:${gift.state}`).join(",");

    if (key !== giftsKey) {
      giftsKey = key;
      gifts.geometry.dispose();
      gifts.geometry = toGeometry(giftsForm(ground, left));
      tag.show(waitingIn(left));
    }
  };

  /** Where letters drift up from, or null when there are none. */
  const sourceOf = (
    kotako: Staged
  ): { at: Vec; material: SpriteMaterial } | null => {
    const spot = toGround(kotako.at);
    const y = ground.standingAt(spot.x, spot.z);

    if (kotako.stance === "curled" && NAPPING.has(kotako.kind)) {
      return { at: [spot.x, y + 0.75, spot.z], material: sleep };
    }

    if (kotako.kind === "listen" && kotako.stance !== "walking") {
      const radio = toGround(RADIO_AT);

      return {
        at: [radio.x, ground.heightAt(radio.x, radio.z) + 1.25, radio.z],
        material: tune,
      };
    }

    return null;
  };

  const floatGlyphs = (kotako: Staged, seconds: number): void => {
    const source = sourceOf(kotako);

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

  return {
    group,
    update: (living, seconds) => {
      moveFerry(living.ferry, seconds);
      layGifts(living.gifts);
      floatGlyphs(living.kotako, seconds);
    },
  };
};
