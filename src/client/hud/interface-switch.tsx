import { SquareArrowDownLeftEnter, SquareArrowUpRightExit } from "lucide-react";

import { FOCUS, ICON, KEY } from "./surface.ts";
import { Tip } from "./tip.tsx";

interface InterfaceSwitchProps {
  /** Whether everything laid over the reef has been put away. */
  bare: boolean;
  onSwitch: () => void;
}

/**
 * Puts away everything laid over the reef, for anyone who would sooner
 * just watch, and brings it back. It is the last of the round keys in the
 * top corner, and the one thing that stays when the rest has gone, so that
 * there is a way back.
 */
export const InterfaceSwitch = ({ bare, onSwitch }: InterfaceSwitchProps) => {
  const Icon = bare ? SquareArrowDownLeftEnter : SquareArrowUpRightExit;

  return (
    <div className="group relative">
      <button
        aria-label="Only the reef"
        aria-pressed={bare}
        className={`${KEY} ${FOCUS}`}
        onClick={onSwitch}
        type="button"
      >
        <span
          aria-hidden="true"
          className="absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2 pointer-fine:hidden"
        />
        <Icon aria-hidden="true" className={`size-5 ${ICON}`} />
      </button>
      <Tip edge="page-end" side="below">
        {bare ? "Show everything" : "Show only the reef"}
      </Tip>
    </div>
  );
};
