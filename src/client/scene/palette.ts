import { Color } from "three";

/**
 * The colours of the reef. Everything is matte and flat: a thing has one
 * colour, give or take, and its shape is read from the light on its facets.
 *
 * Many of the names are the island's still, from before the reef was drawn
 * (see `drawn.ts`). What was a tree is drawn as a coral, so `OLIVE` is a
 * pink and `CYPRESS` a violet; what was grass is sea grass, and the cushion
 * is a sponge.
 */

/** A colour as the renderer works with it: red, green and blue, 0 to 1. */
export type Rgb = readonly [number, number, number];

/** Reads a colour written as "#A07C56". */
export const hex = (value: string): Rgb => {
  const colour = new Color(value);

  return [colour.r, colour.g, colour.b];
};

/** A colour part of the way from one to another: 0 is `from`, 1 is `to`. */
export const blend = (from: Rgb, to: Rgb, amount: number): Rgb => [
  from[0] + (to[0] - from[0]) * amount,
  from[1] + (to[1] - from[1]) * amount,
  from[2] + (to[2] - from[2]) * amount,
];

/** A colour made lighter (above 1) or darker (below 1). */
export const shade = (colour: Rgb, by: number): Rgb => [
  colour[0] * by,
  colour[1] * by,
  colour[2] * by,
];

/** A colour nudged a little lighter or darker, so facets tell apart. */
export const vary = (colour: Rgb, roll: number, amount = 0.05): Rgb =>
  shade(colour, 1 + (roll - 0.5) * 2 * amount);

export const STONE = hex("#E9D0A2");
export const STONE_FACE = hex("#DDBD8C");
export const STONE_PALE = hex("#F1DEB6");
export const SAND = hex("#F0DDB0");
export const SAND_WET = hex("#D9C294");
export const TRACK = hex("#F2E2BE");
export const ROCK_WET = hex("#A08F74");
export const ROCK_WET_FACE = hex("#7F705A");
export const LIMPET = hex("#D9CBAE");
export const SEAWEED = hex("#5E7D3C");
export const SEAWEED_DARK = hex("#4C6A38");
export const SEABED = hex("#E6DDB8");
export const SEABED_DEEP = hex("#B9C9A8");

export const SEA_SHALLOW = hex("#58DACD");
export const SEA = hex("#2FB6B4");
export const SEA_DEEP = hex("#2FA2BE");
export const POOL_WATER = hex("#3FBDB8");

export const TIMBER = hex("#8A7758");
export const TERRACOTTA = hex("#D8713F");
export const PLASTER_SHADE = hex("#DCC8A2");
export const CANVAS = hex("#F4EBD6");

/** The dark inside a window by day, paper, and the glass of a screen. */
export const INDOORS = hex("#6E5744");
export const PAPER = hex("#FBF6EA");
export const SCREEN = hex("#48645C");
export const SCREEN_TEXT = hex("#A9E8B8");
export const POWER_LIGHT = hex("#8FDF86");

/** The plastic of an old computer, gone a little yellow. */
export const PUTTY = hex("#E4D9BD");
export const PUTTY_SHADE = hex("#CBBD9C");
export const PUTTY_KEYS = hex("#F3EBD7");
export const LAMP_GLASS = hex("#FFD98A");

/** Ground with grass on it: sun-dried, and green where there is water. */
export const MEADOW = hex("#D8CE9C");
export const MEADOW_FRESH = hex("#BFCF98");
export const GRASS = hex("#57B383");
export const GRASS_DRY = hex("#D2CC8C");
export const GRASS_FRESH = hex("#2FA07C");
export const MOSS = hex("#4FA98C");
export const POPPY = hex("#E0523A");
export const DAISY = hex("#FBF5E4");
export const BROOM = hex("#F0C744");
export const LAVENDER = hex("#9580D0");

export const CLOUD = hex("#FFFDF8");
export const CLOUD_UNDER = hex("#DCE2EC");

export const CYPRESS = hex("#8E5BD0");
export const CYPRESS_DARK = hex("#6B41A8");
export const SILVER_LEAF = hex("#B79BE8");
export const SILVER_LEAF_DARK = hex("#8E73CC");
export const OLIVE_BARK = hex("#D9C7B4");
export const TEA_LEAF = hex("#EFD452");
export const TEA_LEAF_PALE = hex("#F7E78C");
export const TEA_BARK = hex("#EADCC6");
export const ROSEMARY = hex("#5FA8E0");
export const ROSEMARY_BLOOM = hex("#C9E4FF");
export const OLEANDER = hex("#EE8FA8");
export const MYRTLE = hex("#FF7F6A");
export const FERN = hex("#3FB89A");

export const OLIVE = hex("#FF7FA0");
export const OLIVE_DARK = hex("#E05C84");
export const OLIVE_PALE = hex("#FFA8B8");
export const TRUNK = hex("#E6D5C0");
export const AGAVE = hex("#2FAE9B");
export const LEAF = hex("#FF9A4D");

export const IRON = hex("#4D4A4A");
export const STEEL = hex("#C4CCCB");
export const CHARRED = hex("#3D332E");

export const CUSHION = hex("#F2A65A");
export const CUSHION_SIDE = hex("#D98A44");
export const CUSHION_PIPING = hex("#FFD08A");
export const CUSHION_UNDER = hex("#8A5A30");

/**
 * Kotako's skin: terracotta above, deeper towards the crown of the mantle,
 * and pale along the underside of each arm, where the suckers are.
 */
export const SKIN = hex("#CC5E30");
export const SKIN_DEEP = hex("#A8431F");
export const SKIN_PALE = hex("#F0B58C");
export const EYE_WHITE = hex("#F6EBD2");

/**
 * The animals that get about the reef. The names are the island's, for the
 * animals whose places they took: the hermit crabs' shells are the rabbits'
 * coats, the garden eels' bands the frogs' backs, and the cleaner shrimp is
 * coloured as the bird was (see `drawn.ts`).
 */
export const RABBIT_COATS: readonly Rgb[] = [
  hex("#E8D8C0"),
  hex("#D9A89A"),
  hex("#B9A6CF"),
  hex("#E2C383"),
];

/** The pale of a shell's bands, and of its point. */
export const SCUT = hex("#FBF6EA");

/** The bands a garden eel comes in, and the pale between them. */
export const FROG_BACKS: readonly Rgb[] = [
  hex("#E8973A"),
  hex("#D9822F"),
  hex("#F0AE4E"),
];

export const FROG_THROAT = hex("#F7EFD9");

/** A cleaner shrimp: red above, pale under, with white feelers and legs. */
export const BIRD_BACK = hex("#C9302C");
export const BIRD_BREAST = hex("#F6E3B4");
export const BEAK = hex("#FFF8EE");
export const BIRD_LEG = hex("#F3D9C9");

/** The turtle that comes through the Pass. */
export const TURTLE_SHELL = hex("#5C7A4A");
export const TURTLE_SKIN = hex("#93AE74");
export const TURTLE_BELLY = hex("#EADFA6");

/** A hermit crab, out of its shell, and the sand an eel throws up. */
export const CRAB = hex("#B8324A");
export const CRAB_PALE = hex("#E58C8C");
export const BURROW = hex("#E9DDB4");

export const EYE = hex("#1F1410");
export const CATCHLIGHT = hex("#FFE7C2");

/**
 * Kotako's face: the skin of an eyelid, the line of the mouth, the tongue,
 * and the pink of its cheeks.
 */
export const LID = hex("#CA5C2E");
export const MOUTH = hex("#5E1E1A");
export const TONGUE = hex("#FF8FA0");
export const BLUSH = hex("#FF8C9C");

/**
 * The fish, each kind by its back and its belly. They are drawn a little
 * thin over the sea, which pales them, so their backs are strong colours.
 */
export const FISH_SLATE = hex("#2B3F55");
export const FISH_SILVER = hex("#C9D6DC");
export const FISH_AMBER = hex("#C2491C");
export const FISH_AMBER_PALE = hex("#F2A65A");
export const FISH_BLUE = hex("#1E4F7A");
export const FISH_BLUE_PALE = hex("#6FA8C8");
export const FISH_GOLD = hex("#E0A812");
export const FISH_GOLD_PALE = hex("#F3D36B");

/**
 * The fish that rove over the reef itself, which are seen close to and are
 * drawn solid: stripy ones in yellow with dark bands, round puffy ones the
 * pink of a shell, long slim ones in green, and tiny darters, violet with
 * fins like embers. Their eyes are `EYE`.
 */
export const ROVER_YELLOW = hex("#FFD23F");
export const ROVER_YELLOW_PALE = hex("#FFF0A8");
export const ROVER_BAND = hex("#2A2F5C");
export const ROVER_PINK = hex("#FF9BB0");
export const ROVER_PINK_PALE = hex("#FFE3DA");
export const ROVER_GREEN = hex("#2FB58A");
export const ROVER_GREEN_PALE = hex("#C4F2CF");
export const ROVER_VIOLET = hex("#8A5BFF");

/** A bit of sea glass a visitor's fish leaves Kotako: a frosted green. */
export const SEA_GLASS = hex("#9AD9BF");
export const ROVER_VIOLET_PALE = hex("#D9C8FF");
export const ROVER_EMBER = hex("#FF7A3C");

/**
 * The whale that goes by overhead: a soft blue back, a belly the cream of
 * the inside of a shell with grooves a little darker down it, and pink in
 * its cheeks.
 */
export const WHALE_BACK = hex("#5F8FD6");
export const WHALE_BACK_DEEP = hex("#4674BC");
export const WHALE_BELLY = hex("#F4EEDC");
export const WHALE_GROOVE = hex("#D5CDB6");
export const WHALE_BLUSH = hex("#FF9FB0");

/**
 * The stars. Most are the white of a candle, and a few are cool, gold or
 * faintly rose, as the real ones are.
 */
export const STAR_WARM = hex("#FFF6E0");
export const STAR_COOL = hex("#CDDFFF");
export const STAR_GOLD = hex("#FFDFA6");
export const STAR_ROSE = hex("#FFCDBB");

/** The glow of the river of stars, where they are too many to tell apart. */
export const STAR_RIVER = hex("#8793CC");

/**
 * What grows on the reef and lies on it. The trees the island had are
 * drawn as corals now, in the colours above; these are the reef's own.
 */
export const CORAL_PINK = hex("#FF7FA0");
export const CORAL_ORANGE = hex("#FF9440");
export const CORAL_VIOLET = hex("#A77BF0");
export const CORAL_YELLOW = hex("#F6D34A");
export const CORAL_BONE = hex("#F2E6D2");
export const SPONGE = hex("#8E5BD0");
export const SPONGE_MOUTH = hex("#4A2A78");
export const KELP = hex("#3F9A5C");
export const KELP_DARK = hex("#2C7A52");
export const CLAM_SHELL = hex("#E9DFC8");
export const CLAM_LIP = hex("#2F7BE8");
export const CLAM_LIP_DEEP = hex("#7A3FD0");
export const CONCRETE = hex("#B9B7A8");
export const CONCRETE_SHADE = hex("#96958A");
export const RUST = hex("#B5562C");
export const HULL = hex("#7C6A54");
export const HULL_DARK = hex("#5A4C3E");
export const BUOY = hex("#F2B632");

/** Clams dug into the sand, what is inside one, and the shells left over. */
export const CLAM_MEAT = hex("#FFC9A8");
export const SHELL_EMPTY = hex("#F6EEDC");
export const MUSSEL = hex("#39436E");
export const MUSSEL_PALE = hex("#6C7FB8");

/** Sea grass at the Clam Garden, with its flower and its seed. */
export const SEA_GRASS_FLOWER = hex("#FFF3B8");
export const SEA_GRASS_SEED = hex("#E8C88A");

/** The anemones: their feet, their arms and the tips of them. */
export const ANEMONE_FOOT = hex("#F28C6A");
export const ANEMONE_ARM = hex("#FF9BB8");
export const ANEMONE_ARM_DEEP = hex("#E8689A");
export const ANEMONE_TIP = hex("#FFF0D8");
export const ANEMONE_BUD = hex("#FFC2D4");

/** The tube worms by the vent at the Warm Seep, and their plumes. */
export const WORM_TUBE = hex("#F4EAD6");
export const WORM_TUBE_SHADE = hex("#D9C8AA");
export const WORM_PLUME = hex("#FF5E6E");
export const WORM_PLUME_PALE = hex("#FF9C8A");

/** The sea whips along the ledge at the Pass. */
export const SEA_WHIP = hex("#FF8A5C");
export const SEA_WHIP_PALE = hex("#FFC27A");

/** The fry over the bubble vents. */
export const FRY = hex("#E9F1F4");
