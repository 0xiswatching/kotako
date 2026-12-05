import { useEffect, useMemo, useRef } from "react";

import { hourOfDay } from "../../world/clock.ts";
import { advanceCreature } from "../../world/creature.ts";
import type { ViewerState } from "../../world/viewer.ts";
import { weatherAt } from "../../world/weather.ts";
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
  shot?: Shot;
}

const DEGREES = Math.PI / 180;

const MS_PER_SECOND = 1000;
/** A frame is never taken to be longer than this, however late it comes. */
const LONGEST_FRAME = 0.1;
/** How far the camera swings for each pixel it is dragged, in radians. */
const SWING_PER_PIXEL = 0.006;
const TIP_PER_PIXEL = 0.004;
/** How much one press of a button moves the camera in or out. */
const ZOOM_STEP = 1.5;

/** Follows a finger or a mouse dragging the picture round. */
const followDrags = (element: HTMLCanvasElement, held: Stage): (() => void) => {
  let last: { id: number; x: number; y: number } | null = null;

  const down = (event: PointerEvent): void => {
    last = { id: event.pointerId, x: event.clientX, y: event.clientY };
    element.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent): void => {
    if (last?.id !== event.pointerId) {
      return;
    }
    held.rig.swing(
      (event.clientX - last.x) * SWING_PER_PIXEL,
      (event.clientY - last.y) * TIP_PER_PIXEL
    );
    last = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };
  const up = (event: PointerEvent): void => {
    if (last?.id === event.pointerId) {
      last = null;
    }
  };
  // A pinch on a trackpad arrives as a wheel with the control key held. A
  // plain wheel is left alone, so the page still scrolls.
  const wheel = (event: WheelEvent): void => {
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      held.rig.zoom(Math.exp(event.deltaY * 0.01));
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
  "grid size-9 place-items-center rounded-full bg-white/90 text-stone-700 shadow-sm ring-1 ring-stone-950/10 hover:bg-white hover:text-stone-950";

/** Whether this browser can draw in three dimensions at all. */
const canDraw = (): boolean => {
  try {
    return document.createElement("canvas").getContext("webgl2") !== null;
  } catch {
    return false;
  }
};

/** The island, with Pikku on it, drawn in three dimensions. */
export const IslandScene = ({ state, getNow, shot }: IslandSceneProps) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(state);
  const stage = useRef<Stage | null>(null);
  const able = useMemo(() => canDraw(), []);

  useEffect(() => {
    latest.current = state;
  }, [state]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) {
      return;
    }
    const built = createStage(element);
    stage.current = built;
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
    const stopFollowing = followDrags(element, built);

    let frame = 0;
    let before: number | null = null;
    const draw = (time: number): void => {
      frame = requestAnimationFrame(draw);
      const elapsed =
        before === null
          ? 0
          : Math.min(LONGEST_FRAME, (time - before) / MS_PER_SECOND);
      before = time;
      const now = getNow();
      const { creature, seed } = latest.current;
      const current = advanceCreature(creature, now, seed).creature;
      built.render(
        {
          hour: hourOfDay(now),
          pikku: stagePikku(current, now),
          weather: weatherAt(now, seed),
        },
        // Holding the scene's own clock still stops the walk, the sea and
        // the rest, while Pikku still moves from place to place.
        stillness.matches ? 0 : time / MS_PER_SECOND,
        elapsed
      );
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      resizes.disconnect();
      stopFollowing();
      built.dispose();
      stage.current = null;
    };
  }, [getNow, shot]);

  if (!able) {
    return (
      <p className="grid aspect-4/3 place-items-center rounded-[min(2vw,16px)] bg-sky-100 p-6 text-center text-base/7 text-stone-700 outline -outline-offset-1 outline-stone-950/10 sm:aspect-video sm:text-sm/6">
        This browser cannot draw the island. Everything else on the page still
        says what Pikku is up to.
      </p>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-[min(2vw,16px)] bg-sky-200 outline -outline-offset-1 outline-stone-950/10">
      <canvas
        className="block aspect-4/3 w-full cursor-grab touch-pan-y active:cursor-grabbing sm:aspect-video"
        ref={canvas}
      >
        The island, with Pikku on it.
      </canvas>
      <div className="absolute right-3 bottom-3 flex gap-2">
        <button
          aria-label="Move closer"
          className={BUTTON}
          onClick={() => {
            stage.current?.rig.zoom(1 / ZOOM_STEP);
          }}
          type="button"
        >
          <span aria-hidden="true">+</span>
        </button>
        <button
          aria-label="Move further away"
          className={BUTTON}
          onClick={() => {
            stage.current?.rig.zoom(ZOOM_STEP);
          }}
          type="button"
        >
          <span aria-hidden="true">&minus;</span>
        </button>
      </div>
    </div>
  );
};
