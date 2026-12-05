const ELLIPSIS = "\u2026";

/**
 * One line of plain text, no longer than it may be: line breaks and anything
 * unprintable become spaces, and a line that runs long is cut at a word.
 */
export const clip = (text: string, max: number): string => {
  const line = text
    .replaceAll(/\p{Cc}+/gu, " ")
    .replaceAll(/\s+/gu, " ")
    .trim();

  if (line.length <= max) {
    return line;
  }

  const cut = line.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");

  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}${ELLIPSIS}`;
};
