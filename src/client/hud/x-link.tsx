import { ACCOUNT } from "../routes.ts";
import { SLOT } from "./surface.ts";
import { Tip } from "./tip.tsx";

/**
 * X's own mark, on a square of 24. The icons everywhere else are drawn in
 * line and this one is printed solid, since it is somebody else's mark and
 * is left as they drew it.
 */
const MARK =
  "M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z";

/**
 * The way to Kotako's account on X, where what Kotako posts is posted. It is
 * apart from the reef, as the docs are, and opens in a tab of the browser's.
 * It is the last way in the row along the foot of the screen: X's mark
 * names it, so it has no other name written on it.
 */
export const XLink = () => (
  <div className="group relative flex min-w-0 flex-1 sm:flex-none">
    <a
      aria-label={`${ACCOUNT.label}, in a new tab`}
      className={`${SLOT} opacity-80`}
      href={ACCOUNT.href}
      rel="noopener noreferrer"
      target="_blank"
    >
      <svg
        aria-hidden="true"
        className="fill-foam size-4.5 shrink-0 sm:size-4"
        viewBox="0 0 24 24"
      >
        <path d={MARK} />
      </svg>
    </a>
    <Tip edge="page-end" side="above">
      {ACCOUNT.label}
    </Tip>
  </div>
);
