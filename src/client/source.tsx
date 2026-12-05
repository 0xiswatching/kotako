interface SourceProps {
  /** The address of a page Pikku read, or of a page of this site. */
  link: string;
}

const LINK =
  "text-ink underline decoration-ink/35 underline-offset-2 hover:decoration-ink";

/** The pages of this site that an event can point to, and what to call them. */
const OWN: ReadonlyMap<string, string> = new Map([
  ["/gallery", "See it in the gallery"],
]);

const siteOf = (link: string): string =>
  URL.canParse(link) ? new URL(link).hostname.replace(/^www\./u, "") : link;

/**
 * The link beside something that happened. For something Pikku made it goes
 * to the gallery. For a page Pikku read on the web it goes there, for a
 * visitor to read it too: it opens apart from this site, and passes nothing
 * on about where it came from.
 */
export const Source = ({ link }: SourceProps) => {
  const own = OWN.get(link);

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
