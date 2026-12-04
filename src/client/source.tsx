interface SourceProps {
  /** The address of a page Pikku read. */
  link: string;
}

const siteOf = (link: string): string =>
  URL.canParse(link) ? new URL(link).hostname.replace(/^www\./u, "") : link;

/**
 * A link to a page Pikku read on the web, for a visitor to read it too. It
 * opens apart from this site, and passes nothing on about where it came from.
 */
export const Source = ({ link }: SourceProps) => (
  <a
    className="text-stone-950 underline decoration-stone-950/30 underline-offset-2 hover:decoration-stone-950"
    href={link}
    rel="noopener noreferrer nofollow"
    target="_blank"
  >
    Read it on {siteOf(link)}
  </a>
);
