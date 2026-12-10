import { Share } from "lucide-react";
import { Suspense, lazy, useCallback, useMemo, useState } from "react";

import { dayPhase } from "../../world/clock.ts";
import { advanceCreature, dayNumber } from "../../world/creature.ts";
import { placeOf } from "../../world/describe.ts";
import { energyOf, moodOf } from "../../world/feelings.ts";
import type { FishAsk, VisitorFish } from "../../world/fish.ts";
import { waitingIn } from "../../world/gifts.ts";
import type { ViewerState } from "../../world/viewer.ts";
import { weatherAt } from "../../world/weather.ts";
import { Boundary } from "../hud/boundary.tsx";
import { FishPad, FishSwitch } from "../hud/fish-keys.tsx";
import { Gauges } from "../hud/gauges.tsx";
import { InkFilters } from "../hud/ink.tsx";
import { InterfaceSwitch } from "../hud/interface-switch.tsx";
import { Menu } from "../hud/menu.tsx";
import { Panel } from "../hud/panel.tsx";
import { SoundNotice } from "../hud/sound-notice.tsx";
import { SoundSwitch } from "../hud/sound-switch.tsx";
import { Asleep, Doing, Time } from "../hud/status.tsx";
import { FOCUS, PANE, TIPPED } from "../hud/surface.ts";
import { Overhead } from "../hud/thought.tsx";
import type { Shown } from "../hud/thought.tsx";
import { Tip } from "../hud/tip.tsx";
import { PANEL_COVERS, useBeside } from "../hud/use-beside.ts";
import { usePanel } from "../hud/use-panel.ts";
import { useResting } from "../hud/use-resting.ts";
import { shownOf, useThought } from "../hud/use-thought.ts";
import { Welcome, useWelcome } from "../hud/welcome.tsx";
import type { You } from "../live/fish-messages.ts";
import { useKotako } from "../live/use-kotako.ts";
import { useNow } from "../live/use-now.ts";
import { Brain } from "../panels/brain.tsx";
import { Diary } from "../panels/diary.tsx";
import { Gallery } from "../panels/gallery.tsx";
import { Gifts } from "../panels/gifts.tsx";
import { Memories } from "../panels/memories.tsx";
import portrait from "../panels/stamps/kotako-portrait.webp?url";
import { Treasure } from "../panels/treasure.tsx";
import type { TreasureProps } from "../panels/treasure.tsx";
import type { CardLine } from "../postcard/line.ts";
import { Postcard } from "../postcard/postcard.tsx";
import type { PanelId } from "../routes.ts";
import type { Picked } from "../scene/stage.ts";
import { useTitle } from "../shell.tsx";
import { pop } from "../sound/sound.ts";

/**
 * The reef is drawn with a library big enough to be worth fetching apart
 * from the rest, so that the page's words are there first.
 */
const IslandScene = lazy(async () => {
  const scene = await import("../scene/island-scene.tsx");

  return { default: scene.IslandScene };
});

/** How often what is laid over the reef catches up with it, in real ms. */
const REFRESH_MS = 250;

/** A line on a pane of its own, for when something is up. */
const NOTICE = `px-4.5 py-2 text-center text-base/6 font-medium text-pretty [--pane-depth:0.88] [--pane-round:999px] sm:text-[0.9375rem]/6 ${PANE}`;

/**
 * How far up from the foot of the screen the row of ways reaches, which
 * is where whatever sits over it begins.
 */
const OVER_THE_BAR =
  "bottom-[calc(var(--edge-bottom)+--spacing(14.5))] sm:bottom-[calc(var(--edge-bottom)+--spacing(14))]";

const TITLES: Readonly<Record<PanelId, string>> = {
  brain: "Who Kotako is",
  diary: "Diary",
  gallery: "Gallery",
  gifts: "Gifts",
  memories: "Memories",
  treasure: "Treasure",
};

/** The stamp printed beside a panel's name, for the one that has one. */
const STAMPS: Readonly<Partial<Record<PanelId, string>>> = {
  brain: portrait,
};

/**
 * What each page is drawn by. Each is handed what the reef knows of its
 * coin, which only the page on the treasure looks at: the rest ask the
 * server for what they show.
 */
const CONTENTS: Readonly<
  Record<PanelId, (props: TreasureProps) => React.JSX.Element>
> = {
  brain: Brain,
  diary: Diary,
  gallery: Gallery,
  gifts: Gifts,
  memories: Memories,
  treasure: Treasure,
};

/**
 * The line a postcard would be of, of what is in the water over Kotako's
 * head: what it wrote, or else what it is thinking. Null when neither is
 * up, and for one that is fading.
 */
export const lineInWater = (
  said: Shown | null,
  thought: Shown | null,
  day: number
): CardLine | null => {
  if (said?.open === true) {
    return { day, text: said.text, written: true };
  }

  return thought?.open === true
    ? { day, text: thought.text, written: false }
    : null;
};

interface WorldProps {
  state: ViewerState;
  connected: boolean;
  getNow: () => number;
  /** How much of the right of the screen a panel is covering, in pixels. */
  covered: number;
  /** Whether everything laid over the reef has been put away. */
  bare: boolean;
  /** Whether a page is open, which on a narrow screen covers the card. */
  reading: boolean;
  /** Opens the diary over the reef. Null while the diary is open. */
  onDiary: (() => void) | null;
  /**
   * Puts away the note for someone who has not been before. Null when the
   * note is not to show: it has been read, or a panel is open over it.
   */
  onMet: (() => void) | null;
  /**
   * The fish visitors swim as, which is this viewer's, and whether the
   * camera rides behind it.
   */
  visitors: {
    fish: readonly VisitorFish[];
    yours: string | null;
    riding: boolean;
  };
  /** What a tap on the reef does, for a visitor who is a fish. */
  onTap: (picked: Picked) => void;
  /** Has the camera ride behind the viewer's fish, or stop. */
  onRide: () => void;
  /** This viewer's fish, and a way to ask things of it. */
  you: You;
  ask: (ask: FishAsk) => void;
}

/**
 * The reef filling the screen, with a little laid over it on thin panes of
 * the green of Kotako's prints: Kotako's card in the top corner, with what
 * it is doing and a line to each thing about how it is, the clock in the
 * other, and word of anything that is up over the foot of the screen. With that
 * put away, three things stay. One is what Kotako is thinking and saying,
 * which is Kotako's and not the page's. One is the word that touch with the
 * reef has been lost, since from then on the picture may not be what is so.
 * The last is word that the reef's sound is off, which nobody would
 * otherwise know to turn on.
 */
const World = ({
  state,
  connected,
  getNow,
  covered,
  bare,
  reading,
  onDiary,
  onMet,
  visitors,
  onTap,
  onRide,
  you,
  ask,
}: WorldProps) => {
  const now = useNow(getNow, REFRESH_MS);
  const { creature } = advanceCreature(state.creature, now, state.seed);

  // A thought explains one activity, so it goes once that activity is over.
  const stillDoingIt =
    creature.activity.startedAt === state.creature.activity.startedAt;

  const thought = shownOf(
    useThought(state.thought, state.creature.activity.startedAt, stillDoingIt)
  );

  // What Kotako said goes with the thought of the turn it was said on.
  const said = shownOf(
    useThought(state.said?.text ?? null, state.said?.at ?? 0, stillDoingIt)
  );

  // A postcard is of the line that was up when it was asked for, and stays
  // that line's however long it is looked at.
  const inWater = lineInWater(said, thought, dayNumber(creature, now));
  const [card, setCard] = useState<CardLine | null>(null);

  return (
    <>
      <div className="fixed inset-0">
        <Suspense fallback={<div className="bg-sea size-full" />}>
          <IslandScene
            activePlace={placeOf(creature.activity).id}
            covered={covered}
            getNow={getNow}
            overhead={
              thought === null && said === null ? null : (
                <Overhead said={said} thought={thought} />
              )
            }
            onTap={onTap}
            state={state}
            visitors={visitors}
            whole
          />
        </Suspense>
      </div>
      {/*
        Kotako's card, in the top corner: its name, what it is doing, and a
        line to each need and feeling. While a line of Kotako's is in the
        water, a small key beside its name makes a postcard of it. While
        Kotako sleeps it says when it will wake. It has no portrait, as Kotako is there to be seen. On a
        narrow screen an open page covers it.
      */}
      {bare ? null : (
        <section
          aria-label="How Kotako is"
          className={`rests-a-little fixed top-(--edge-top) left-(--edge-left) flex w-[calc(100vw-var(--edge-left)-var(--edge-right)-10rem)] flex-col gap-2.5 px-4.5 pt-3 pb-3.5 [--pane-round:1.4rem] max-sm:gap-2 max-sm:px-3.5 max-sm:pt-2 max-sm:pb-2.5 max-sm:[--pane-round:1.1rem] data-open:max-sm:hidden sm:w-76 ${PANE} ${TIPPED}`}
          data-open={reading ? "" : undefined}
        >
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <p className="font-display text-[1.3125rem]/6 font-bold max-sm:text-[1.0625rem]/5">
                Kotako
              </p>
              <Doing activity={creature.activity} />
            </div>
            {inWater === null ? null : (
              <div className="group relative shrink-0">
                <button
                  aria-label="Make a postcard of this line"
                  className={`hover:bg-foam/15 -mt-0.5 -mr-1.5 grid size-8 place-items-center rounded-full ${FOCUS}`}
                  onClick={() => {
                    setCard(inWater);
                  }}
                  type="button"
                >
                  <Share
                    aria-hidden="true"
                    className="stroke-foam size-4 stroke-2"
                  />
                </button>
                <Tip side="below">Make a postcard</Tip>
              </div>
            )}
          </div>
          <Asleep
            activity={creature.activity}
            clockScale={state.clockScale}
            now={now}
            onDiary={onDiary}
          />
          <Gauges
            energy={energyOf(creature)}
            mood={moodOf(creature)}
            needs={creature.needs}
          />
        </section>
      )}
      {/*
        The clock, beside the round keys in the other top corner, which the
        page itself lays down. On a narrow screen it is under them, and an
        open page covers it.
      */}
      {bare ? null : (
        <div
          className="rests fixed top-[calc(var(--edge-top)+--spacing(12.5))] right-(--edge-right) z-10 data-open:max-sm:hidden sm:top-(--edge-top) sm:right-[calc(var(--edge-right)+--spacing(37))]"
          data-open={reading ? "" : undefined}
        >
          <Time
            now={now}
            phase={dayPhase(now)}
            weather={weatherAt(now, state.seed)}
          />
        </div>
      )}
      {/*
        Over the foot of the screen, above the bar: the note for a first
        visit, word that the sound is off, and word of trouble, which is
        that touch with the reef has been lost.
      */}
      <div
        className={`pointer-events-none fixed left-0 z-10 flex max-w-full flex-col items-start gap-3 px-(--edge-left) *:pointer-events-auto max-sm:right-0 max-sm:items-center ${OVER_THE_BAR}`}
      >
        {bare || reading ? null : (
          <FishPad
            ask={ask}
            onRide={onRide}
            riding={visitors.riding}
            you={you}
          />
        )}
        {onMet === null ? null : <Welcome onClose={onMet} />}
        <SoundNotice />
        {connected ? null : (
          <output className={NOTICE}>
            Lost touch with the reef. Trying again.
          </output>
        )}
      </div>
      {card === null ? null : (
        <Postcard
          line={card}
          onClose={() => {
            setCard(null);
          }}
        />
      )}
    </>
  );
};

/**
 * The mark the page wears while what is laid over the reef is drawn back:
 * once it has been left alone for a while, and not while a page is open,
 * which someone is reading.
 */
const restingMark = (resting: boolean, panel: PanelId | null): "" | undefined =>
  resting && panel === null ? "" : undefined;

/** How many gifts are on the doorstep, as far as is known yet. */
const inDoorstep = (state: ViewerState | null): number =>
  waitingIn(state?.gifts ?? []);

/**
 * What a tap on the reef does: a visitor who is a fish swims where they
 * tap, or after Kotako. For anyone else a tap is nothing.
 */
const swimOn =
  (ask: (ask: FishAsk) => void, yours: string | null) =>
  (picked: Picked): void => {
    if (yours !== null) {
      ask(picked.kotako ? { do: "follow" } : { do: "swim", to: picked.at });
    }
  };

interface IslandProps {
  /** The panel the address asked for, if it asked for one. */
  opened: PanelId | null;
}

/**
 * Whether the camera rides behind the viewer's fish, which it can only while
 * there is one, and a way to change that.
 */
const useRide = (yours: string | null) => {
  const [ride, setRide] = useState(false);
  const riding = ride && yours !== null;

  const onRide = useCallback(() => {
    setRide(!riding);
  }, [riding]);

  return { onRide, riding };
};

/**
 * The reef, with Kotako on it, as it is right now. It is the whole page:
 * everything else there is to see opens over it.
 */
export const Reef = ({ opened }: IslandProps) => {
  const { ask, connected, fish, getNow, state, you } = useKotako();
  const { riding, onRide } = useRide(you.id);

  const visitors = useMemo(
    () => ({ fish, riding, yours: you.id }),
    [fish, riding, you.id]
  );

  const onTap = useMemo(() => swimOn(ask, you.id), [ask, you.id]);

  const [panel, show] = usePanel(opened);

  // Opening a panel and shutting one each make their own little pop.
  const open = useCallback(
    (next: PanelId | null): void => {
      pop(next !== null);
      show(next);
    },
    [show]
  );

  const beside = useBeside();
  const [unmet, meet] = useWelcome();

  // A narrow screen has room for the reef or for what is laid over it,
  // and not for both, so it begins with only the reef. An open page brings
  // the rest back, to be read by.
  const [hidden, setHidden] = useState(!beside);
  const bare = hidden && panel === null;

  const resting = useResting();

  // A narrow screen has no note for a first visit: there it covered Kotako,
  // whom the visitor had come to see.
  const noted = unmet && beside && panel === null && !bare;
  const Contents = panel === null ? null : CONTENTS[panel];
  useTitle(panel === null ? null : TITLES[panel]);

  return (
    <div
      className="text-ink isolate"
      data-resting={restingMark(resting, panel)}
    >
      <h1 className="sr-only">Kotako&rsquo;s World</h1>
      <InkFilters />
      {state === null ? (
        <div className="bg-sea fixed inset-0 grid place-items-center p-6">
          <output className={NOTICE}>Looking for Kotako&hellip;</output>
        </div>
      ) : (
        <World
          bare={bare}
          connected={connected}
          covered={panel !== null && beside ? PANEL_COVERS : 0}
          getNow={getNow}
          onDiary={
            panel === "diary"
              ? null
              : () => {
                  open("diary");
                }
          }
          ask={ask}
          onMet={noted ? meet : null}
          onRide={onRide}
          onTap={onTap}
          reading={panel !== null}
          state={state}
          visitors={visitors}
          you={you}
        />
      )}
      {/*
        The row of ways to the pages, along the foot of the screen. It stays
        where it is when a page opens, which stops short of it.
      */}
      {bare ? null : (
        <div
          className={`rests pointer-events-none fixed inset-x-0 bottom-(--edge-bottom) flex justify-center px-(--edge-left) *:pointer-events-auto ${TIPPED}`}
        >
          <Menu
            coin={state?.coin !== undefined}
            onOpen={open}
            open={panel}
            waiting={inDoorstep(state)}
          />
        </div>
      )}
      {/*
        The round keys, in the top corner: being a fish, the reef's sound, and the one
        that puts everything else away, which is last and does not move when
        it is pressed, so that it can be pressed again.
      */}
      <div
        className={`rests fixed top-(--edge-top) right-(--edge-right) flex items-center gap-2 ${TIPPED}`}
      >
        {bare ? null : (
          <>
            <FishSwitch ask={ask} connected={connected} you={you} />
            <SoundSwitch />
          </>
        )}
        <InterfaceSwitch
          bare={bare}
          onSwitch={() => {
            if (bare) {
              setHidden(false);

              return;
            }

            setHidden(true);

            if (panel !== null) {
              open(null);
            }
          }}
        />
      </div>
      {panel === null || Contents === null ? null : (
        <Panel
          onClose={() => {
            open(null);
          }}
          stamp={STAMPS[panel] ?? null}
          title={TITLES[panel]}
        >
          {/* A new one for each page, so that one page's trouble is not the next's. */}
          <Boundary key={panel}>
            <Contents coin={state?.coin ?? null} />
          </Boundary>
        </Panel>
      )}
    </div>
  );
};
