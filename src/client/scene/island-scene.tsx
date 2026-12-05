import { LocateFixed, Minus, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

import { hourOfDay } from "../../world/clock.ts";
import { advanceCreature } from "../../world/creature.ts";
import type { PlaceId } from "../../world/map.ts";
import { PLACES, PLACE_IDS } from "../../world/map.ts";
import type { ViewerState } from "../../world/viewer.ts";
import { weatherAt } from "../../world/weather.ts";
import { ferryAt } from "./ferry.ts";
import { describeGifts } from "./gifts.ts";
import { smoothstep } from "./maths.ts";
import { hang } from "./overhead.ts";
import { below, createPace, tierFor } from "./quality.ts";
import type { Tier } from "./quality.ts";
import { createStage } from "./stage.ts";
import type { Stage } from "./stage.ts";
import { stage as stagePikku } from "./staging.ts";

/** Where the camera starts off, away from where it would be left alone. */
export interface Shot {
  /** How far round it is swung, and how far up it is tipped, in degrees. */
  swing: number;
  tip: number;
  /** How many times further away it is than usual. */
  zoom: number;
}

interface IslandSceneProps {
  state: ViewerState;
  getNow: () => number;
  /** The place Pikku is at or heading for, which is picked out by name. */
  activePlace?: PlaceId;
  shot?: Shot;
  /** How much work goes into each frame. Left out, the device decides. */
  tier?: Tier;
  /**
   * Whether the scene is the whole page. If it is, there is nothing behind
   * it to scroll, so a wheel and a finger both move the camera.
   */
  whole?: boolean;
  /** What hangs in the air over Pikku's head, such as a thought. */
  overhead?: ReactNode;
  /**
   * How many pixels down the right-hand side are covered by something, so
   * that Pikku can be kept out from behind it.
   */
  covered?: number;
}

/** Where this device starts, before any frame has been timed. */
const startingTier = (): Tier =>
  tierFor({
    cores: navigator.hardwareConcurrency || 4,
    touch: window.matchMedia("(pointer: coarse)").matches,
  });

/** A place's name as a label: "the Leafy Patch" becomes "Leafy Patch". */
const labelFor = (name: string): string => name.replace(/^the /u, "");

const LABELS = PLACE_IDS.map((id) => ({ id, name: labelFor(PLACES[id].name) }));

/** How far back the camera is as the names of the places come into view. */
const NAMES_FROM = 28;
const NAMES_BY = 52;
/** How far above a place its name is hung, in metres. */
const NAME_LIFT = 3;
const PERCENT = 100;

/** Hangs each place's name over the place, once the camera is far enough. */
const hangNames = (list: HTMLUListElement, built: Stage): void => {
  for (const [index, id] of PLACE_IDS.entries()) {
    const item = list.children[index];
    if (item instanceof HTMLElement) {
      const seen = built.see(PLACES[id], NAME_LIFT);
      const clear = seen.inView
        ? smoothstep((seen.distance - NAMES_FROM) / (NAMES_BY - NAMES_FROM))
        : 0;
      item.style.opacity = String(clear);
      item.style.left = `${seen.x * PERCENT}%`;
      item.style.top = `${seen.y * PERCENT}%`;
    }
  }
};

/** How much of the top of the picture the page keeps for its own things. */
const TAKEN = 64;

/** Keeps what hangs over Pikku's head over Pikku's head. */
const hangOverhead = (holder: HTMLElement, built: Stage): void => {
  const frame = holder.parentElement;
  if (!frame) {
    return;
  }
  const seen = built.overhead();
  const hung = hang({
    across: frame.clientWidth,
    height: holder.offsetHeight,
    taken: TAKEN,
    width: holder.offsetWidth,
    x: seen.x * frame.clientWidth,
    y: seen.y * frame.clientHeight,
  });
  holder.style.visibility = seen.ahead ? "visible" : "hidden";
  holder.style.transform = `translate(${hung.left}px, ${hung.top}px) translate(-50%, -100%)`;
  holder.style.setProperty("--tail", `${hung.tail}px`);
};

const DEGREES = Math.PI / 180;

const MS_PER_SECOND = 1000;
/** A frame is never taken to be longer than this, however late it comes. */
const LONGEST_FRAME = 0.1;
/** How far the camera swings for each pixel it is dragged, in radians. */
const SWING_PER_PIXEL = 0.006;
const TIP_PER_PIXEL = 0.004;
/** How much one press of a button moves the camera in or out. */
const ZOOM_STEP = 1.5;
/** How much a pinch on a trackpad, and a turn of a wheel, move it. */
const ZOOM_PER_PINCH = 0.01;
const ZOOM_PER_WHEEL = 0.0016;

interface Held {
  x: number;
  y: number;
}

const apart = (fingers: ReadonlyMap<number, Held>): number => {
  const [first, second] = [...fingers.values()];
  return first && second
    ? Math.hypot(first.x - second.x, first.y - second.y)
    : 0;
};

/**
 * Follows fingers or a mouse on the picture. One swings the camera round,
 * and two moving together or apart move it in and out.
 */
const followDrags = (
  element: HTMLCanvasElement,
  held: Stage,
  whole: boolean
): (() => void) => {
  const fingers = new Map<number, Held>();

  const down = (event: PointerEvent): void => {
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    element.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent): void => {
    const last = fingers.get(event.pointerId);
    if (!last) {
      return;
    }
    const before = apart(fingers);
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (fingers.size === 1) {
      held.rig.swing(
        (event.clientX - last.x) * SWING_PER_PIXEL,
        (event.clientY - last.y) * TIP_PER_PIXEL
      );
      return;
    }
    const after = apart(fingers);
    if (before > 0 && after > 0) {
      held.rig.zoom(before / after);
    }
  };
  const up = (event: PointerEvent): void => {
    fingers.delete(event.pointerId);
  };
  // A pinch on a trackpad arrives as a wheel with the control key held. A
  // plain wheel is left to scroll the page, unless there is no page to scroll.
  const wheel = (event: WheelEvent): void => {
    const pinch = event.ctrlKey || event.metaKey;
    if (pinch || whole) {
      event.preventDefault();
      held.rig.zoom(
        Math.exp(event.deltaY * (pinch ? ZOOM_PER_PINCH : ZOOM_PER_WHEEL))
      );
    }
  };

  element.addEventListener("pointerdown", down);
  element.addEventListener("pointermove", move);
  element.addEventListener("pointerup", up);
  element.addEventListener("pointercancel", up);
  element.addEventListener("wheel", wheel, { passive: false });
  return () => {
    element.removeEventListener("pointerdown", down);
    element.removeEventListener("pointermove", move);
    element.removeEventListener("pointerup", up);
    element.removeEventListener("pointercancel", up);
    element.removeEventListener("wheel", wheel);
  };
};

const BUTTON =
  "relative grid size-11 place-items-center rounded-full bg-white/85 shadow-sm ring-1 ring-stone-950/5 backdrop-blur-md hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 sm:size-10";
const ICON = "size-5 shrink-0 stroke-stone-700";
/** Makes a small button big enough for a finger. */
const REACH =
  "absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2 pointer-fine:hidden";

/** Whether this browser can draw in three dimensions at all. */
const canDraw = (): boolean => {
  try {
    return document.createElement("canvas").getContext("webgl2") !== null;
  } catch {
    return false;
  }
};

/**
 * The island, with Pikku on it, drawn in three dimensions. It fills whatever
 * it is put in.
 */
export const IslandScene = ({
  state,
  getNow,
  activePlace,
  shot,
  tier: asked,
  whole = false,
  overhead,
  covered = 0,
}: IslandSceneProps) => {
  const [tier, setTier] = useState<Tier>(() => asked ?? startingTier());
  const canvas = useRef<HTMLCanvasElement>(null);
  const names = useRef<HTMLUListElement>(null);
  const over = useRef<HTMLDivElement>(null);
  const latest = useRef(state);
  const room = useRef(covered);
  const stage = useRef<Stage | null>(null);
  const able = useMemo(() => canDraw(), []);

  useEffect(() => {
    latest.current = state;
  }, [state]);

  useEffect(() => {
    room.current = covered;
    stage.current?.makeRoom(covered);
  }, [covered]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) {
      return;
    }
    const built = createStage(element, tier);
    const pace = createPace();
    stage.current = built;
    built.makeRoom(room.current);
    if (shot) {
      built.rig.swing(shot.swing * DEGREES, shot.tip * DEGREES);
      built.rig.zoom(shot.zoom);
      built.rig.hold();
    }
    const stillness = window.matchMedia("(prefers-reduced-motion: reduce)");
    const resizes = new ResizeObserver(() => {
      built.resize();
    });
    resizes.observe(element);
    built.resize();
    const stopFollowing = followDrags(element, built, whole);

    let frame = 0;
    let before: number | null = null;
    const draw = (time: number): void => {
      frame = requestAnimationFrame(draw);
      const took = before === null ? 0 : (time - before) / MS_PER_SECOND;
      const elapsed = Math.min(LONGEST_FRAME, took);
      before = time;
      // A device that cannot keep up is given less to do. The canvas is
      // made afresh for it, as how a canvas draws is settled only once.
      const lower = asked ? null : below(tier);
      if (lower && pace.tooSlow(took)) {
        setTier(lower);
      }
      const now = getNow();
      const { creature, gifts, seed } = latest.current;
      const current = advanceCreature(creature, now, seed).creature;
      built.render(
        {
          ferry: ferryAt(current.activity, now),
          gifts: gifts ?? [],
          hour: hourOfDay(now),
          pikku: stagePikku(current, now),
          weather: weatherAt(now, seed),
        },
        // Holding the scene's own clock still stops the walk, the sea and
        // the rest, while Pikku still moves from place to place.
        stillness.matches ? 0 : time / MS_PER_SECOND,
        elapsed
      );
      if (names.current) {
        hangNames(names.current, built);
      }
      if (over.current) {
        hangOverhead(over.current, built);
      }
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      resizes.disconnect();
      stopFollowing();
      built.dispose();
      stage.current = null;
    };
  }, [asked, getNow, shot, tier, whole]);

  const gifts = describeGifts(state.gifts ?? []);

  if (!able) {
    return (
      <p className="grid size-full place-items-center bg-sky-100 p-6 text-center text-base/7 text-pretty text-stone-700 sm:text-sm/6">
        This browser cannot draw the island. Everything else here still says
        what Pikku is up to.
      </p>
    );
  }

  return (
    <div className="relative size-full overflow-hidden bg-sky-200">
      <canvas
        className="block size-full cursor-grab not-data-whole:touch-pan-y active:cursor-grabbing data-whole:touch-none"
        data-whole={whole ? "" : undefined}
        key={tier}
        ref={canvas}
      >
        The island, with Pikku on it.
      </canvas>
      <ul className="pointer-events-none absolute inset-0" ref={names}>
        {LABELS.map((label) => (
          <li
            className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/90 px-2.5 py-0.5 text-sm font-medium whitespace-nowrap text-stone-700 opacity-0 shadow-sm ring-1 ring-stone-950/5 data-active:bg-stone-900 data-active:text-white data-active:shadow-none"
            data-active={label.id === activePlace ? "" : undefined}
            key={label.id}
          >
            {label.name}
          </li>
        ))}
      </ul>
      {overhead === undefined ? null : (
        <div
          className="pointer-events-none invisible absolute top-0 left-0 will-change-transform"
          ref={over}
        >
          {overhead}
        </div>
      )}
      {gifts.length > 0 ? (
        <ul aria-label="Gifts on the island" className="sr-only">
          {gifts.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : null}
      <div
        className="absolute right-(--edge-right) bottom-(--edge-bottom) flex gap-2 data-whole:max-sm:bottom-[calc(var(--edge-bottom)+--spacing(13))] data-whole:max-sm:flex-col"
        data-whole={whole ? "" : undefined}
      >
        <button
          aria-label="Back to Pikku"
          className={BUTTON}
          onClick={() => {
            stage.current?.rig.reset();
          }}
          type="button"
        >
          <span aria-hidden="true" className={REACH} />
          <LocateFixed aria-hidden="true" className={ICON} />
        </button>
        <button
          aria-label="Move closer"
          className={BUTTON}
          onClick={() => {
            stage.current?.rig.zoom(1 / ZOOM_STEP);
          }}
          type="button"
        >
          <span aria-hidden="true" className={REACH} />
          <Plus aria-hidden="true" className={ICON} />
        </button>
        <button
          aria-label="Move further away"
          className={BUTTON}
          onClick={() => {
            stage.current?.rig.zoom(ZOOM_STEP);
          }}
          type="button"
        >
          <span aria-hidden="true" className={REACH} />
          <Minus aria-hidden="true" className={ICON} />
        </button>
      </div>
    </div>
  );
};
