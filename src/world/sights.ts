import { WATCH_COOLDOWN_SECONDS, WATCH_SECONDS } from "./activities.ts";
import type { AnimalKind } from "./animals.ts";
import { animalsAt, isAsleep } from "./animals.ts";
import { SECOND, dayPhase } from "./clock.ts";
import { areLampsComingOn, isDark } from "./daylight.ts";
import type { PlaceId } from "./map.ts";
import { PLACE_IDS } from "./map.ts";
import { moonAt } from "./moon.ts";
import { hash32, hashUnit } from "./random.ts";
import { tideAt } from "./tide.ts";
import { weatherAt } from "./weather.ts";

/**
 * What the other animals are seen getting up to while Kotako sits with them.
 * The world never moves them and keeps nothing about them, so what there is
 * to see is worked out from who they are, where they live, the time and the
 * world's seed, like the weather.
 *
 * It is news about the animals, written plainly, for Kotako to think about or
 * not. Kotako sits with them many times a day, so there has to be a good deal
 * of it, and it has to belong to the moment: what a lot of crabs does in a
 * surge after dark is not what it does on a warm afternoon. A few things
 * told over and over would be all Kotako ever knew of them.
 */

/**
 * When a thing might be seen: any time they are up, once they are asleep,
 * or at a time that has things of its own. Those are the sea when it is
 * not calm, the ends of the day, the dark, a bright moon and each part of
 * the tide.
 */
export const WHENS = [
  "up",
  "asleep",
  "surge",
  "warm",
  "murky",
  "early",
  "late",
  "dark",
  "moonlit",
  "high",
  "falling",
  "low",
  "rising",
] as const;

export type When = (typeof WHENS)[number];

/** A time that has things of its own to be seen. */
export type Occasion = Exclude<When, "up" | "asleep">;

/** What is written of some animals, by when it might be seen. */
type Told = Readonly<Partial<Record<When, readonly string[]>>>;

/**
 * What might be seen of each kind, wherever it lives. Nothing here leans on
 * what stands at a place. The two that sleep have nothing for the dark or
 * the moon, as they are down by then.
 */
const BY_KIND: Readonly<Record<AnimalKind, Told>> = {
  crabs: {
    dark: [
      "They were busier than by day, and the sound of shells on stone carried.",
      "Only the feelers of one showed in the dark, sweeping to and fro.",
      "One was dragging something bigger than itself, a little way at a time.",
      "Two met, tapped claws for a while and went on past each other.",
      "One climbed as high as it could get in the dark and stayed up there.",
      "One tried on an empty shell, by feel, and went back to its own.",
      "They moved about in the dark by small starts, and stopped all together when anything stirred.",
    ],
    early: [
      "One was still out in the open from the night, and made for cover as the light came.",
      "They were slow after the night, and one had not come out of its shell at all.",
      "The first light showed where they had been: thin tracks in the sand, going everywhere.",
    ],
    late: [
      "They were coming out as the light went, one shell after another.",
      "One that had not moved all day got up and walked off as if late for something.",
      "They were livelier than by day, and getting livelier.",
    ],
    moonlit: [
      "The moon came down bright enough for each shell to have a shadow.",
      "One sat in a patch of moonlight with both claws up, at nothing or at the moon.",
      "Their tracks showed pale in the sand under the moon, crossing and crossing.",
    ],
    murky: [
      "They went about slowly in the cloudy water, feeling ahead with their claws.",
      "One sat tight in its shell and let the silt settle on it.",
      "Two walked into each other in the murk, and each drew in at once.",
    ],
    surge: [
      "Each of them had drawn in and shut the door with a claw, and rolled where the surge sent it.",
      "One was tumbled over twice, came out, looked about and carried on.",
      "They had wedged themselves in wherever a shell would wedge, and waited.",
      "One held on to a stone with every leg while the water pulled at its shell.",
    ],
    up: [
      "One tried on an empty shell, turned round in it twice and went back to the old one.",
      "Two wanted the same shell, and stood either side of it with their claws up.",
      "One fell off what it was climbing, drew in, waited and started up again.",
      "The big one walked straight over a small one without seeming to notice.",
      "One picked at a stone with both claws, a bit to the mouth from each in turn.",
      "One drew right into its shell when nothing had happened, and came out slowly.",
      "One wiped each eye with a claw, one and then the other.",
      "Three of them stood in a row by size, as if waiting for the biggest to move house.",
      "One carried a scrap of weed about for a long time and then put it down nowhere in particular.",
      "One came a few steps nearer, stopped with its feelers going and went back.",
    ],
    warm: [
      "They had found what shade there was and packed into it, shell against shell.",
      "One sat in the open with its shell tipped back and its legs slack.",
      "Nobody climbed anything. A feeler moved now and then, and that was all.",
    ],
  },
  eels: {
    asleep: [
      "They were all down in their burrows, and the sand was flat where they had been.",
      "One hole had a little heap of sand over it, like a lid.",
      "The tip of one head showed in a hole for a moment and went down again.",
      "A grain of sand rolled into one of the holes, and nothing came up to see about it.",
      "One had left an eye's width of itself out, and slept like that.",
      "The sand over one burrow rose and fell a very little, and that was all.",
      "Two holes side by side had the same small lid of sand, as if they had agreed on it.",
    ],
    early: [
      "They came up one at a time, each a little higher as the light grew.",
      "One came up, looked round and went straight back down for a while longer.",
      "They had only just come up, and every one of them yawned, wide, in turn.",
    ],
    late: [
      "They were standing lower as the light went, a little less of each one showing.",
      "One by one they sank until only the heads were out.",
      "The smallest one had gone down already, and came up once more for a last look.",
    ],
    murky: [
      "They stood shorter than usual in the cloudy water, and kept looking about.",
      "One snapped at a speck of silt, spat it out and snapped at the next.",
      "Each of them leaned out to see through the murk, and none could.",
    ],
    surge: [
      "The surge bent them all one way and then all the other, and they let it.",
      "They had drawn down to half their height, and bowed with every swell.",
      "One was pulled almost flat, and stood up again the moment the water let go.",
      "Sand blew across them in sheets, and each one shut its eyes until it passed.",
    ],
    up: [
      "They all sank into the sand at once, then came up one by one as if nothing had happened.",
      "Two neighbours leaned at each other with their mouths open, and neither would back down.",
      "One picked something out of the water, tasted it and let it go.",
      "They all faced the same way, into the current, like grass in a wind.",
      "The smallest one stood up taller than it should and nearly came out of its hole.",
      "One sank down, turned round inside its burrow and came up facing the other way.",
      "One swayed out of time with all the rest, and did not seem to know.",
      "A shadow went over, and every one of them was gone before it had passed.",
      "One watched a speck drift the whole way past and snapped at it too late.",
      "One stretched as far as it could towards its neighbour's patch of water, and was glared at.",
    ],
    warm: [
      "They stood right up out of the sand, as tall as they go, and hardly swayed.",
      "The water was so still that they had to lean and reach for anything to eat.",
      "Nobody bickered. They stood in the warm like a row of reeds.",
    ],
  },
  fish: {
    asleep: [
      "They had tucked in for the night, each one still, with its silver gone dull.",
      "One drifted a little out of its place in its sleep and was nudged back.",
      "They hung just over the bottom, hardly a tail moving among them.",
      "One slept with its nose in a crack and its tail out.",
      "A fin moved now and then to keep one of them where it was, and nothing else did.",
      "The smallest ones slept in the middle, with the bigger ones round them.",
      "One woke, swam a slow circle and settled back where it had been.",
    ],
    early: [
      "They were feeding near the top, and the water there was full of small flashes.",
      "The light was thin, and they were only dark shapes in it.",
      "They had only just come out, and swam faster than they do later in the day.",
    ],
    late: [
      "They were only dark shapes by now, moving under the last of the light.",
      "They had drawn closer together as the light went.",
      "A few had dropped down to where they sleep already, and the rest kept circling over them.",
    ],
    murky: [
      "The water was cloudy, and they showed only when they turned.",
      "They kept closer together than usual, each in sight of the next.",
      "They came out of the murk all at once, very near, and went back into it.",
    ],
    surge: [
      "The surge carried the whole school one way and then back, and they swam as if it were not there.",
      "They had turned to face the swell, all of them, and held their places in it.",
      "Each swell pulled the school long and thin, and each lull let it round again.",
      "They kept lower than usual, under the worst of it.",
    ],
    up: [
      "They all turned at once, as if one of them had given the word.",
      "A little one came right up close, had a look and shot off.",
      "They went round and round the same patch of nothing, quite content.",
      "A small one fell behind, noticed and raced to catch up.",
      "One swam the wrong way round, against all the rest, for one whole turn.",
      "They drifted for a while without swimming, all pointing the same way.",
      "The school split in two round nothing at all, and joined up again.",
      "They flashed all together as they turned, like one bright thing.",
      "One rose, took something from the top of the water and came back down to its place.",
      "The whole school stopped dead for a moment, and then went on.",
    ],
    warm: [
      "They hung in the water hardly moving a fin.",
      "The water was clear and still, and every one of them had a shadow on the sand below.",
      "They swam slowly, and kept turning back to where the water was cooler.",
    ],
  },
  shrimp: {
    dark: [
      "Their white feelers showed in the dark before anything else of them did.",
      "Something large and slow hung in the dark while they went over it, and then it was gone.",
      "They were busier than by day, all of them picking at once.",
      "One swam a short way up into the dark and dropped back onto its stone.",
      "Their eyes shone a little whenever they turned the right way.",
      "One stood at the very edge of its stone, rocking, with no one there to see.",
      "The small ones kept close to the big one in the dark, and moved when it moved.",
    ],
    early: [
      "They were out at the edge already, rocking from side to side, open for the day.",
      "The first fish of the morning came by to be seen to, and all of them went at once.",
      "One was still cleaning its own feelers, one at a time, before it would start.",
    ],
    late: [
      "The last fish of the day held still for them with its mouth open.",
      "They went on rocking at the edge as the light went, though nothing came.",
      "One by one they came in from the edge and began on each other.",
    ],
    moonlit: [
      "The moon came down on their white stripes, and they looked like small lit things.",
      "Their feelers threw long thin shadows in the moonlight, waving.",
      "One rocked from side to side in a patch of moonlight, as if the moon might want cleaning.",
    ],
    murky: [
      "Their white feelers were the only clear thing in the cloudy water.",
      "They kept wiping the silt off themselves, feelers first.",
      "One picked specks out of the murk as they drifted by, and ate some of them.",
    ],
    surge: [
      "They held on with every leg, and their feelers streamed out behind them.",
      "One was lifted off its stone, swam hard and got back on at the next lull.",
      "They had backed into a crack, all of them, with only the feelers out.",
      "Each swell laid their feelers flat, and each lull let them up again.",
    ],
    up: [
      "One rocked from side to side at the edge, the way they do to say they are open.",
      "A small fish came and held still, and two of them went over it from nose to tail.",
      "One reached out with one white feeler, touched something and thought about it.",
      "Two crossed feelers for a moment, by accident, and both jumped.",
      "One cleaned its own legs, one after another, all the way round.",
      "The big one took the best stone and the others arranged themselves around it.",
      "One walked backwards the whole way across, and got where it was going.",
      "One picked at a spot on the stone for a long time, and the spot looked no different.",
      "One leaned so far out to wave at a passing fish that it had to catch itself.",
      "They all stopped and held their feelers still at once, then went on as before.",
    ],
    warm: [
      "They kept to the shaded side and did very little.",
      "One stood with its feelers held straight up, and they did not move.",
      "A fish hung waiting in the warm water, and they took a long time getting to it.",
    ],
  },
};

/**
 * What might be seen of one lot and no other, as it leans on where they
 * live: the bit of reef the scene gives them, how many of them it draws
 * there and what stands near by. A change to any of those belongs here too.
 * The tide is plainest over the Shallows, so what the fish do at each part
 * of it is here.
 */
const BY_LOT: Readonly<Partial<Record<PlaceId, Told>>> = {
  clams: {
    asleep: [
      "The sand beyond the clams was dotted with small holes, and every one of them was shut.",
      "One hole near the flat rock stayed open a crack, with an eye in it.",
    ],
    up: [
      "The dozen of them stood in the sand beyond the clams, each in a hole of its own.",
      "One leaned out to watch a clam shut, and jumped back when it did.",
      "The ones nearest the heap of empty shells stood a little taller than the rest, as if on a hill.",
      "One had its burrow right beside a clam, and the two of them took turns to be up.",
      "A strand of sea grass drifted in among them, and each one ducked as it went by.",
      "The row along the edge of the sand stood tallest, where the water runs fastest.",
      "One had dug its hole too near a mussel stone, and kept bumping it as it swayed.",
      "Two at the far end stood wound once round each other, and then stood apart.",
    ],
  },
  den: {
    up: [
      "One climbed the stack of shells on the doorstep and sat on the top one.",
      "One looked over every shell on the doorstep, and kept its own.",
      "The three of them sat about the doorstep, a claw's reach apart, facing three different ways.",
      "One went a little way into the mouth of the den, stopped where the dark begins and came back.",
      "One climbed a sea whip until it bent, and rode it down.",
      "Two of them wanted the same hollow under the shelf, and ended up sharing it.",
      "One sat so long in one place that a bit of weed settled on its shell and stayed there.",
      "One knocked a shell off the doorstep, and then spent a long time looking at where it had been.",
    ],
  },
  dropoff: {
    asleep: [
      "They slept in under the lip of the reef, in a row along the ledge.",
      "One slept at the foot of the long ribbon of weed, hard up against it.",
    ],
    up: [
      "They hung out over the edge, with nothing under them but blue.",
      "The school poured over the lip, down the wall a little way and back up.",
      "One went further out into the blue than the rest, and came back fast.",
      "They held their places in the current off the edge, all facing into it.",
      "A few of them swam in and out of the long ribbon of weed as it streamed.",
      "Something large went by far below, and the whole school pulled in tight against the wall.",
      "They kept to the very edge, where the reef stops, as if it were a line drawn for them.",
      "The school stretched out along the lip in a long thin band, and then bunched up again.",
    ],
  },
  mooring: {
    up: [
      "One climbed the chain a few links, looked up it and came back down.",
      "One stood on the instrument panel and waved its feelers at the blinking light.",
      "The five of them were spread along the top edge of the block, rocking, like a sign.",
      "Two of them wanted the same link of the chain, though the chain has plenty.",
      "One walked the cable from the panel as far as the chain, and back.",
      "One kept touching the block where it hums, and drawing its feelers away.",
      "They went over the weed on the block bit by bit, and then went over it again.",
      "All five lined up along the top of the block, and then all five left it.",
    ],
  },
  seep: {
    up: [
      "One stood where the warm water comes up and let the sand dance round its legs.",
      "Three sat along the stones at the edge, and the fourth could not find room.",
      "One rode the warm water up a little way and drifted back down onto a stone.",
      "One sat under the edge of the flat slab and watched from there.",
      "Two set off across the hollow side by side, and one turned back halfway.",
      "One picked the dancing grains out of the water one at a time and dropped each.",
      "One held its feelers in the warm stream until they shook, and took them out.",
      "The four of them had a stone each, and all four stones were warm ones.",
    ],
  },
  shallows: {
    asleep: [
      "They slept in under the table coral, packed close in its shade.",
      "A few slept among the twigs of the sunken branch, one to a fork.",
    ],
    falling: [
      "The water was thinning over the sand, and they kept moving out towards the deeper end.",
      "One stayed too long over the highest sand and had to hurry after the rest.",
      "They let the falling water carry them off the reef top, a little at a time.",
    ],
    high: [
      "There was a good deal of water over the sand, and they used all of it, top to bottom.",
      "They swam over coral that is nearly at the top of the water most of the day.",
      "The school had spread out wide, with room for once.",
    ],
    low: [
      "The top of the water was close overhead, and they swam in a thin flat sheet under it.",
      "They had less water to turn in, and went round in a tighter ring.",
      "Their backs showed dark where the water was thinnest.",
    ],
    rising: [
      "Each swell carried them a little further in over the reef top, and they let it.",
      "They kept nosing in over the sand the water had just deepened.",
      "One ran in ahead of the others on a swell, and back out with the next.",
    ],
    up: [
      "The ripples of light ran over their backs as well as over the sand.",
      "They went out as far as the far coral head, round it and back in.",
      "One went off to look at the coral heads at the end and came back in a hurry.",
      "They passed through the shade of the table coral, went dark and came out bright again.",
      "The whole school turned over the sunken branch, and every side caught the sun at once.",
      "Two swam side by side a little apart from the school for a long way, and then slipped back in.",
      "A few of them picked at the sand, and puffed out what was not food.",
      "Their shadows went over the sand under them, a second school keeping time.",
    ],
  },
  wreck: {
    up: [
      "One had climbed the rudder and sat on top of it, looking down at the others.",
      "One went in at the neck of a bottle, found it too small and backed out.",
      "One climbed the hanging net, a knot at a time, and came down faster than it went up.",
      "Two of them went through the heap of sea glass, picking pieces up and putting them down.",
      "One sat in a coil of rope as if the rope were a shell.",
      "The four of them went in under the hull one after another, and came out the other side in a different order.",
      "One walked the length of the rail, right to the end, and had to walk back.",
      "The biggest one had the shade under the stern and would not give it up.",
    ],
  },
};

/**
 * Everything written for the animals at a place, for one of the times it
 * might be seen: what is true of their kind, then what is true of that lot
 * alone. It is empty where nothing is written, and where nobody lives.
 */
export const sightsAt = (place: PlaceId, when: When): readonly string[] => {
  const kind = animalsAt(place);

  return kind === null
    ? []
    : [...(BY_KIND[kind][when] ?? []), ...(BY_LOT[place]?.[when] ?? [])];
};

/** How much of the moon has to be lit for the night to be a bright one. */
const MOONLIT_FROM = 0.6;

/**
 * Which end of the day it is, or the dark between them. The small lights
 * and the dark go by the hours the scene draws them, as a look round does.
 */
const hourSeen = (at: number): Occasion | null => {
  if (isDark(at)) {
    return "dark";
  }

  if (areLampsComingOn(at)) {
    return "late";
  }

  return dayPhase(at) === "dawn" ? "early" : null;
};

/**
 * The times with things of their own that a moment is. There is always the
 * tide, which only the fish over the Shallows have anything to show for. A
 * night is a bright one when most of the moon is lit and no surge is
 * breaking up the top of the water it shines through.
 */
export const occasionsAt = (at: number, seed: number): Occasion[] => {
  const weather = weatherAt(at, seed);
  const hour = hourSeen(at);

  const bright =
    hour === "dark" && weather !== "surge" && moonAt(at).lit >= MOONLIT_FROM;

  const found: (Occasion | null)[] = [
    weather === "calm" ? null : weather,
    hour,
    bright ? "moonlit" : null,
    tideAt(at, seed).state,
  ];

  return found.flatMap((occasion) => occasion ?? []);
};

/**
 * How long it is from one watch of a lot to the soonest there can be
 * another: the watch itself, and then for as long as they stay shy. Time is
 * cut into turns of that length, and no two watches of a lot begin in the
 * same one.
 */
export const SIGHT_EVERY_MS = (WATCH_SECONDS + WATCH_COOLDOWN_SECONDS) * SECOND;

/**
 * Of the watches there is something of the moment to tell, the share that
 * are told it. The rest are told what the lot might do at any time.
 */
const OCCASION_SHARE = 0.5;

/** These keep each choice here apart from everything else that is hashed. */
const LOT_SALT = 5903;
const STRIDE_SALT = 6211;

/** The largest whole number that goes into both of two others. */
const sharedBy = (first: number, second: number): number => {
  let [larger, smaller] = [first, second];

  while (smaller !== 0) {
    [larger, smaller] = [smaller, larger % smaller];
  }

  return larger;
};

/**
 * Which of a number of things comes up at a turn. It steps through them by
 * a stride that shares nothing with how many there are, so over that many
 * turns in a row every one of them comes up once, and none comes up again
 * until the rest have had their turn. The key says where it starts and how
 * long the stride is, so that each lot goes through its own in its own
 * order. A stride of one, or of one less than them all, would go through
 * them as they are written, so another is taken where there is one.
 */
const dealt = (count: number, turn: number, key: number): number => {
  const strides = Array.from({ length: count }, (_, step) => step + 1).filter(
    (step) => sharedBy(step, count) === 1
  );

  const mixing = strides.filter((step) => step > 1 && step < count - 1);
  const from = mixing.length > 0 ? mixing : strides;
  const stride = from[key % from.length] ?? 1;
  const start = hash32(key, STRIDE_SALT) % count;

  return ((turn % count) * stride + start) % count;
};

/**
 * Which of the times a watch is told as. Asleep, there is nothing else to
 * tell. Otherwise it is one of the moment's own times, for a share of the
 * watches, and what the lot might do at any time for the rest.
 */
const whenSeen = (
  place: PlaceId,
  kind: AnimalKind,
  at: number,
  seed: number,
  roll: number
): When => {
  if (isAsleep(kind, at)) {
    return "asleep";
  }

  const occasions = occasionsAt(at, seed).filter(
    (occasion) => sightsAt(place, occasion).length > 0
  );

  return (
    occasions[Math.floor((roll / OCCASION_SHARE) * occasions.length)] ?? "up"
  );
};

/**
 * What the animals at a place were up to while Kotako watched, or null where
 * nobody lives. It goes by when the watching began, so the same visit is
 * always told the same way. A lot is never seen doing the same thing at two
 * watches running that are told as the same time, nor again until it has
 * done everything else written for that time.
 */
export const sightOf = (
  place: PlaceId,
  startedAt: number,
  seed: number
): string | null => {
  const kind = animalsAt(place);

  if (kind === null) {
    return null;
  }

  const lot = hash32(seed, PLACE_IDS.indexOf(place) + LOT_SALT);
  const turn = Math.floor(startedAt / SIGHT_EVERY_MS);
  const when = whenSeen(place, kind, startedAt, seed, hashUnit(lot, turn));
  const sights = sightsAt(place, when);
  const key = hash32(lot, WHENS.indexOf(when));

  return sights[dealt(sights.length, turn, key)] ?? null;
};
