import type { ReactNode } from "react";

interface TipProps {
  /** Which side of the thing it names it shows on. */
  side: "above" | "below";
  /** Which part of that thing it lines up with. */
  align?: "start" | "middle" | "end";
  children: ReactNode;
}

/**
 * A name for something that is only an icon. It shows while the icon is
 * pointed at or reached by the keyboard. The thing named must sit beside it
 * in an element with the classes `group relative`, and carry its own label
 * for anyone who cannot see this.
 */
export const Tip = ({ side, align = "middle", children }: TipProps) => (
  <p
    aria-hidden="true"
    className="pointer-events-none absolute z-10 rounded-full bg-stone-900 px-2.5 py-1 text-sm/5 font-medium whitespace-nowrap text-white tabular-nums not-group-hover:not-group-has-focus-visible:hidden data-[align=end]:right-0 data-[align=middle]:left-1/2 data-[align=middle]:-translate-x-1/2 data-[align=start]:left-0 data-[side=above]:bottom-full data-[side=above]:-translate-y-2 data-[side=below]:top-full data-[side=below]:translate-y-2"
    data-align={align}
    data-side={side}
  >
    {children}
  </p>
);
