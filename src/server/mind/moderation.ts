/**
 * Everything Pikku says or thinks is shown to anyone who visits, so words
 * that come from a model are checked before they are shown.
 */

/** Whether some words are fit to be shown. True means they are. */
export type Moderate = (text: string) => Promise<boolean>;

/** For a mind whose every word we wrote ourselves. */
export const trustWords: Moderate = () => Promise.resolve(true);

const MODEL = "omni-moderation-latest";

/** Long enough for a healthy answer, short enough not to hold a turn up. */
const TIMEOUT_MS = 5000;

/** The one part of the OpenAI client this uses. */
export interface ModerationClient {
  moderations: {
    create: (
      body: { input: string; model: string },
      options?: { signal?: AbortSignal }
    ) => Promise<{ results: { flagged: boolean }[] }>;
  };
}

/**
 * Checks words with OpenAI's moderation endpoint, which is free to use. It
 * throws if the check cannot be made. Callers treat that as a failed check.
 */
export const createModerator =
  (client: ModerationClient, timeoutMs = TIMEOUT_MS): Moderate =>
  async (text) => {
    const { results } = await client.moderations.create(
      { input: text, model: MODEL },
      { signal: AbortSignal.timeout(timeoutMs) }
    );
    // An answer with no verdict in it is not a pass.
    return results.length > 0 && results.every((result) => !result.flagged);
  };

/** Whether words passed the check. A check that could not be made is a fail. */
export const isFitToShow = async (
  moderate: Moderate,
  text: string
): Promise<boolean> => {
  try {
    return await moderate(text);
  } catch {
    return false;
  }
};
