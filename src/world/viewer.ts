import type { Creature } from "./creature.ts";
import type { GiftOnMap } from "./gifts.ts";
import type { Said, WorldEvent } from "./world.ts";

/**
 * Everything the viewer is sent. It is small on purpose: the whole thing is
 * re-sent to every viewer on each change. The viewer works out where Kotako is
 * and how Kotako feels between updates from the snapshot and the shared rules.
 */
export interface ViewerState {
  /** World milliseconds per real millisecond. 1 unless the clock is sped up. */
  clockScale: number;
  seed: number;
  creature: Creature;
  /**
   * Why Kotako is doing what Kotako is doing, in Kotako's own words. Null when
   * the turn that began it had nothing to say.
   */
  thought: string | null;
  /**
   * What Kotako wrote in ink on the turn that began it, if anything. It is
   * up for as long as the thought of that turn is.
   */
  said: Said | null;
  /** The most recent things that happened, newest first. */
  events: WorldEvent[];
  /**
   * What visitors have left that is still to be found, and the last few
   * things Kotako kept. A world from before there were gifts has none.
   */
  gifts?: GiftOnMap[];
  /** Kotako's coin, on a reef that has one and has been able to read it. */
  coin?: CoinOnReef;
}

/** One wallet that holds some of Kotako's coin. */
export interface CoinHolder {
  /** The start of its address, which tells it from the others. */
  id: string;
  /** How much of all the coin there is it holds, from 0 to 1. */
  share: number;
}

/** What the treasury holds. */
export interface CoinTreasury {
  /** In SOL. */
  sol: number;
  /** Of Kotako's own coin. Null while that cannot be read. */
  coins: number | null;
}

/** A shell back for a kept gift, on a reef that gives them. */
export interface CoinShell {
  /** How much one is, in SOL. */
  sol: number;
  /** The address of the wallet they are sent from. */
  from: string;
}

/**
 * What is known of Kotako's coin, for the picture to be drawn from. None of
 * it is told to Kotako, who knows nothing of money.
 */
export interface CoinOnReef {
  /** The coin's address on Solana. */
  mint: string;
  /** The address of the wallet that is the treasury, if one is named. */
  treasuryAddress: string | null;
  /** The largest holders that are people's wallets, biggest first. */
  holders: CoinHolder[];
  /** When one of them last took a good deal more, in world time, if ever. */
  whaleAt: number | null;
  /** Null until the treasury has been read. */
  treasury: CoinTreasury | null;
  /** What is sent back for a kept gift, or null on a reef that sends none. */
  shell: CoinShell | null;
}

/** The name of the one world there is. Viewers connect to it by this name. */
export const CREATURE_NAME = "kotako";

/** How many recent events the viewer is sent. */
export const VIEWER_EVENTS = 8;

/** Sent to a viewer as it connects, so it can line its clock up with ours. */
export interface ClockMessage {
  type: "kotako:clock";
  /** The world time on the server at the moment of sending. */
  now: number;
}

export const CLOCK_MESSAGE = "kotako:clock";
