/**
 * Settings that may be left out. `wrangler types` writes the rest of `Env`
 * from wrangler.jsonc, and these are added to it.
 */
interface Env {
  /**
   * The secret key of the Turnstile widget that checks a visitor is a
   * person. Without it, and off a developer's own machine, nothing can be
   * left for Pikku.
   */
  TURNSTILE_SECRET_KEY?: string;
  /**
   * The secret that opens the admin page. Without one of at least sixteen
   * characters there is no admin page.
   */
  ADMIN_SECRET?: string;
}
