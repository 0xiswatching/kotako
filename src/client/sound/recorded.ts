import type { Bed } from "./mix.ts";
import bubbles from "./recorded/bubbles.mp3?url";
import current from "./recorded/current.mp3?url";
import deep from "./recorded/deep.mp3?url";
import eating from "./recorded/eating.mp3?url";
import fish from "./recorded/fish.mp3?url";
import hum from "./recorded/hum.mp3?url";
import panel from "./recorded/panel.mp3?url";
import phone from "./recorded/phone.mp3?url";
import open from "./recorded/pop-open.mp3?url";
import shut from "./recorded/pop-shut.mp3?url";
import shrimp from "./recorded/shrimp.mp3?url";
import surge from "./recorded/surge.mp3?url";
import whales from "./recorded/whales.mp3?url";

/**
 * Where each of the reef's sounds is kept. They are recordings, made for
 * Kotako with a sound model and packed small, and this is only their
 * addresses: none of them is fetched until it is first heard.
 */
export const RECORDED: Readonly<Record<Bed, string>> = {
  bubbles,
  current,
  deep,
  eating,
  fish,
  hum,
  panel,
  phone,
  shrimp,
  surge,
  whales,
};

/** The two pops: a bubble for something opened, and one for something shut. */
export const POPS = { open, shut } as const;
