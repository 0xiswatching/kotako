/**
 * How ink hangs in water, as a filter for the stylesheet to draw with.
 * `ink-cloud` pushes the edge of a shape about, for the puff of ink Kotako
 * writes in, which the stylesheet then softens: it is the one thing over
 * the reef with an edge that is not clean.
 *
 * It is worked out once for a shape and kept, since nothing about a puff's
 * ink changes from one frame to the next. A browser that cannot do it draws
 * the puff plain.
 */
export const InkFilters = () => (
  <svg aria-hidden="true" className="absolute size-0" focusable="false">
    <defs>
      <filter height="180%" id="ink-cloud" width="160%" x="-30%" y="-40%">
        <feTurbulence
          baseFrequency="0.022"
          numOctaves="3"
          result="swirl"
          seed="5"
          type="fractalNoise"
        />
        <feDisplacementMap
          in="SourceGraphic"
          in2="swirl"
          scale="22"
          xChannelSelector="R"
          yChannelSelector="G"
        />
      </filter>
    </defs>
  </svg>
);
