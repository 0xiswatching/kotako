import { METRES_PER_UNIT } from "./island.ts";
import { beam, box, quad, triangle } from "./kit.ts";
import type { Vec } from "./kit.ts";
import { SHOP } from "./layout.ts";
import {
  CANVAS,
  INDOORS,
  LAMP_GLASS,
  PAPER,
  PLASTER,
  PLASTER_SHADE,
  SCREEN,
  STONE_FACE,
  STONE_PALE,
  TERRACOTTA,
  TIMBER,
  TIMBER_DARK,
  TIMBER_PALE,
  shade,
} from "./palette.ts";
import { pot, table, tiledRoof, tiledSlope } from "./props.ts";
import { createPiece, onGround, setDown, turnOf } from "./site.ts";
import type { Piece, Site } from "./site.ts";

/**
 * The Milk Bar: a plastered corner shop with a tiled roof, a hatch to serve
 * from with the radio on its counter, and a lean-to at the side where the
 * old computer lives. It is built about its own middle, with its front
 * towards -z and +x to the right of someone inside looking out.
 */

const HALF_WIDTH = (SHOP.width * METRES_PER_UNIT) / 2;
const HALF_DEPTH = (SHOP.depth * METRES_PER_UNIT) / 2;
const EAVES = 2.5;
const RIDGE = 3.7;
const FRONT = -HALF_DEPTH;

/** How far along the front the hatch and the door are. */
const HATCH_AT = -2;
const DOOR_AT = 1.9;

/** How high the counter is: low enough for Pikku to see the radio. */
const COUNTER = 0.74;

const shell = (piece: Piece): void => {
  box(
    piece.solid,
    [0, -0.5, 0],
    [HALF_WIDTH * 2 + 0.3, 0.85, HALF_DEPTH * 2 + 0.3],
    {
      side: STONE_FACE,
      top: STONE_PALE,
    }
  );
  box(piece.solid, [0, 0.3, 0], [HALF_WIDTH * 2, EAVES - 0.3, HALF_DEPTH * 2], {
    side: PLASTER,
    top: PLASTER_SHADE,
  });

  // The gable at each end, between the walls and the roof.
  for (const side of [-1, 1]) {
    const x = side * HALF_WIDTH;

    const corners: readonly [Vec, Vec, Vec] = [
      [x, EAVES, -HALF_DEPTH],
      [x, EAVES, HALF_DEPTH],
      [x, RIDGE - 0.1, 0],
    ];

    triangle(piece.solid, corners[0], corners[1], corners[2], PLASTER);
    triangle(piece.solid, corners[0], corners[2], corners[1], PLASTER);
  }

  tiledRoof(piece.solid, {
    depth: HALF_DEPTH * 2 + 1.2,
    eaves: EAVES - 0.12,
    ridge: RIDGE,
    width: HALF_WIDTH * 2 + 0.8,
  });
};

/** How many stripes the awning has, and how wide it is. */
const STRIPES = 8;
const AWNING_WIDTH = 3.2;

const awning = (piece: Piece): void => {
  const stripe = AWNING_WIDTH / STRIPES;

  for (let index = 0; index < STRIPES; index += 1) {
    const left = HATCH_AT - AWNING_WIDTH / 2 + index * stripe;
    const colour = index % 2 === 0 ? TERRACOTTA : CANVAS;

    const corners: readonly [Vec, Vec, Vec, Vec] = [
      [left, 2.2, FRONT],
      [left + stripe, 2.2, FRONT],
      [left + stripe, 1.78, FRONT - 1.3],
      [left, 1.78, FRONT - 1.3],
    ];

    quad(piece.solid, corners, colour);
    quad(
      piece.solid,
      [corners[3], corners[2], corners[1], corners[0]],
      shade(colour, 0.86)
    );
    // The scalloped edge that hangs down at the front.
    quad(
      piece.solid,
      [
        [left, 1.78, FRONT - 1.3],
        [left + stripe, 1.78, FRONT - 1.3],
        [left + stripe, 1.62, FRONT - 1.3],
        [left, 1.62, FRONT - 1.3],
      ],
      shade(colour, 0.94)
    );
    quad(
      piece.solid,
      [
        [left, 1.62, FRONT - 1.3],
        [left + stripe, 1.62, FRONT - 1.3],
        [left + stripe, 1.78, FRONT - 1.3],
        [left, 1.78, FRONT - 1.3],
      ],
      shade(colour, 0.8)
    );
  }

  for (const side of [-1, 1]) {
    const x = HATCH_AT + (side * AWNING_WIDTH) / 2;
    beam(
      piece.solid,
      [x, 1.5, FRONT],
      [x, 1.78, FRONT - 1.3],
      0.05,
      TIMBER_DARK
    );
  }
};

const radio = (piece: Piece): void => {
  const y = COUNTER + 0.07;
  const z = FRONT - 0.34;
  box(piece.solid, [HATCH_AT, y, z], [0.56, 0.34, 0.22], {
    side: TERRACOTTA,
    top: shade(TERRACOTTA, 1.08),
  });
  // Its speaker, its dial and its two knobs, on the face that looks out.
  box(
    piece.solid,
    [HATCH_AT - 0.1, y + 0.06, z - 0.115],
    [0.28, 0.22, 0.02],
    CANVAS
  );
  box(
    piece.solid,
    [HATCH_AT + 0.17, y + 0.17, z - 0.115],
    [0.14, 0.1, 0.02],
    PAPER
  );

  for (const knob of [0.12, 0.22]) {
    box(
      piece.solid,
      [HATCH_AT + knob, y + 0.05, z - 0.12],
      [0.05, 0.05, 0.03],
      INDOORS
    );
  }

  // A handle, and an aerial pulled all the way out.
  beam(
    piece.solid,
    [HATCH_AT - 0.2, y + 0.38, z],
    [HATCH_AT + 0.2, y + 0.38, z],
    0.03,
    INDOORS
  );

  for (const side of [-0.2, 0.2]) {
    beam(
      piece.solid,
      [HATCH_AT + side, y + 0.33, z],
      [HATCH_AT + side, y + 0.38, z],
      0.03,
      INDOORS
    );
  }

  beam(
    piece.solid,
    [HATCH_AT + 0.24, y + 0.34, z + 0.06],
    [HATCH_AT + 0.5, y + 0.95, z + 0.06],
    0.016,
    TIMBER_DARK
  );
};

const front = (piece: Piece): void => {
  // The hatch: dark inside by day, and lit from inside after dark.
  box(
    piece.glass,
    [HATCH_AT, COUNTER + 0.1, FRONT - 0.01],
    [2.3, 1.05, 0.04],
    INDOORS
  );

  for (const side of [-1, 1]) {
    box(
      piece.solid,
      [HATCH_AT + side * 1.2, COUNTER, FRONT - 0.03],
      [0.1, 1.25, 0.08],
      TIMBER
    );
  }

  box(
    piece.solid,
    [HATCH_AT, COUNTER + 1.15, FRONT - 0.03],
    [2.5, 0.1, 0.08],
    TIMBER
  );
  box(piece.solid, [HATCH_AT, COUNTER, FRONT - 0.3], [2.7, 0.07, 0.62], {
    side: TIMBER_DARK,
    top: TIMBER_PALE,
  });

  for (const side of [-1, 1]) {
    beam(
      piece.solid,
      [HATCH_AT + side * 1.15, COUNTER - 0.5, FRONT],
      [HATCH_AT + side * 1.15, COUNTER, FRONT - 0.5],
      0.07,
      TIMBER_DARK
    );
  }

  awning(piece);
  radio(piece);

  // The door, and a lamp over it.
  box(piece.solid, [DOOR_AT, 0.3, FRONT - 0.03], [1.04, 1.94, 0.08], TIMBER);
  box(
    piece.solid,
    [DOOR_AT, 0.3, FRONT - 0.06],
    [0.84, 1.82, 0.06],
    TIMBER_DARK
  );
  box(piece.solid, [DOOR_AT, 0, FRONT - 0.45], [1.3, 0.3, 0.7], {
    side: STONE_FACE,
    top: STONE_PALE,
  });
  box(
    piece.solid,
    [DOOR_AT, 2.3, FRONT - 0.12],
    [0.22, 0.05, 0.24],
    TIMBER_DARK
  );
  box(
    piece.glass,
    [DOOR_AT, 2.14, FRONT - 0.14],
    [0.16, 0.16, 0.16],
    LAMP_GLASS
  );
  piece.lamps.push([DOOR_AT, 2.1, FRONT - 0.5]);

  // A window in the wall at each end.
  for (const side of [-1, 1]) {
    box(
      piece.glass,
      [side * (HALF_WIDTH + 0.01), 1.15, 0.9],
      [0.04, 0.8, 0.9],
      INDOORS
    );
    box(
      piece.solid,
      [side * (HALF_WIDTH + 0.02), 1.05, 0.9],
      [0.1, 0.1, 1.1],
      TIMBER
    );
  }

  // A bench to sit on, and a crate of bottles.
  table(piece.solid, [0.2, 0, FRONT - 0.45], [1.4, 0.36, 0.42], TIMBER_PALE);
  box(
    piece.solid,
    [3.1, 0, FRONT - 0.45],
    [0.62, 0.3, 0.46],
    TIMBER_PALE,
    0.15
  );

  for (const [index, across] of [-0.18, 0, 0.18].entries()) {
    pot(
      piece.solid,
      [3.1 + across, 0.3, FRONT - 0.45 + (index - 1) * 0.05],
      0.075,
      PAPER,
      [
        [0, 0.6],
        [1.6, 0.6],
        [2.2, 0.3],
        [3, 0.3],
      ]
    );
  }
};

/** Where the lean-to's desk stands, out from the end wall. */
const DESK_AT = HALF_WIDTH + 1;
const DESK_HEIGHT = 0.45;

const leanTo = (piece: Piece): void => {
  const out = HALF_WIDTH + 3.3;
  tiledSlope(
    piece.solid,
    [
      [HALF_WIDTH, 2.34, -2.1],
      [HALF_WIDTH, 2.34, 0.9],
    ],
    [
      [out, 1.8, -2.1],
      [out, 1.8, 0.9],
    ]
  );
  // One post, at the back, so that nothing stands in front of Pikku.
  box(piece.solid, [out - 0.2, 0, 0.8], [0.14, 1.78, 0.14], TIMBER);
  beam(
    piece.solid,
    [out - 0.2, 1.78, -2.1],
    [out - 0.2, 1.78, 0.9],
    0.12,
    TIMBER_DARK
  );

  for (const z of [-2.04, 0.84]) {
    beam(
      piece.solid,
      [HALF_WIDTH, 2.26, z],
      [out - 0.2, 1.8, z],
      0.12,
      TIMBER_DARK
    );
  }

  beam(
    piece.solid,
    [HALF_WIDTH, 1.2, -2.04],
    [HALF_WIDTH + 1.1, 2.06, -2.04],
    0.09,
    TIMBER_DARK
  );

  // The desk, and the old computer on it, its screen facing out.
  table(piece.solid, [DESK_AT, 0, -0.6], [0.8, DESK_HEIGHT, 1.3], TIMBER);
  box(piece.solid, [DESK_AT - 0.18, DESK_HEIGHT, -0.6], [0.4, 0.38, 0.46], {
    side: CANVAS,
    top: shade(CANVAS, 1.03),
  });
  box(
    piece.glass,
    [DESK_AT + 0.03, DESK_HEIGHT + 0.07, -0.6],
    [0.02, 0.25, 0.34],
    SCREEN
  );
  box(
    piece.solid,
    [DESK_AT + 0.24, DESK_HEIGHT, -0.6],
    [0.16, 0.03, 0.42],
    shade(CANVAS, 0.9)
  );
  box(piece.solid, [DESK_AT - 0.1, 0, 0.45], [0.5, 0.4, 0.5], TIMBER_PALE, 0.2);
};

export const buildMilkBar = (site: Site): void => {
  const piece = createPiece();
  shell(piece);
  front(piece);
  leanTo(piece);
  setDown(site, piece, onGround(site, SHOP.at), turnOf(SHOP));
};
