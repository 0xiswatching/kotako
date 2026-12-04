interface SourceProps {
  /** The address of a page Pikku read, or of a page of this site. */
  link: string;
}

const LINK =
  "text-stone-950 underline decoration-stone-950/30 underline-offset-2 hover:decoration-stone-950";

/** The pages of this site that an event can point to, and what to call them. */
const OWN: Readonly<Record<string, string>> = {
  "/gallery": "See it in the gallery",
};

const siteOf = (link: string): string =>
  URL.canParse(link) ? new URL(link).hostname.replace(/^www\./u, "") : link;

/**
 * The link beside something that happened. For something Pikku made it goes
 * to the gallery. For a page Pikku read on the web it goes there, for a
 * visitor to read it too: it opens apart from this site, and passes nothing
 * on about where it came from.
 */
export const Source = ({ link }: SourceProps) => {
  const own = OWN[link];
  if (own !== undefined) {
    return (
      <a className={LINK} href={link}>
        {own}
      </a>
    );
  }

  return (
    <a
      className={LINK}
      href={link}
      rel="noopener noreferrer nofollow"
      target="_blank"
    >
      Read it on {siteOf(link)}
    </a>
  );
};
