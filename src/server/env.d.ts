/**
 * Settings that may be left out. `wrangler types` writes the rest of `Env`
 * from wrangler.jsonc, and these are added to it.
 */
interface Env {
  /**
   * The secret key of the Turnstile widget that checks a visitor is a
   * person. Without it, and off a developer's own machine, nothing can be
   * left for Kotako.
   */
  TURNSTILE_SECRET_KEY?: string;
  /**
   * Where word is sent when something is wrong with Kotako: the address of
   * an incoming webhook, over HTTPS. Without it nobody is told.
   */
  ALERT_WEBHOOK_URL?: string;
  /**
   * The Client ID of the app at X that Kotako posts through. Without it, and
   * the secret below, Kotako has no name on X and is offered nothing to do
   * there.
   */
  X_CLIENT_ID?: string;
  /** The Client Secret of the same app. */
  X_CLIENT_SECRET?: string;
  /**
   * The secret of the wallet a shell is sent from for a kept gift: 64 bytes
   * in base 58, as a wallet on Solana writes one out. Without it nothing is
   * ever sent. It should be a wallet of its own, holding only what may be
   * given away.
   */
  SHELL_WALLET_SECRET_KEY?: string;
}
