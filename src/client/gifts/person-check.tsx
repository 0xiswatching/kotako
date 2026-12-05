import { useEffect, useRef } from "react";

/** The parts of Cloudflare Turnstile's script that are used here. */
interface Turnstile {
  render: (
    element: HTMLElement,
    options: {
      sitekey: string;
      theme: "light";
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
    }
  ) => string;
  remove: (widget: string) => void;
}

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const SCRIPT =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** The script, added to the page the first time it is wanted. */
const scriptTag = (): HTMLScriptElement => {
  const found = document.querySelector<HTMLScriptElement>(
    `script[src="${SCRIPT}"]`
  );

  if (found) {
    return found;
  }

  const script = document.createElement("script");
  script.src = SCRIPT;
  script.async = true;
  document.head.append(script);

  return script;
};

interface PersonCheckProps {
  /** The public key of the site's Turnstile widget. */
  siteKey: string;
  /** Called with proof of a person, and with null when it runs out. */
  onToken: (token: string | null) => void;
}

/**
 * Cloudflare's check that a visitor is a person and not a script. Most
 * people never have to do anything: it passes on its own after a moment. A
 * proof can only be used once, so give this a new `key` to ask again.
 */
export const PersonCheck = ({ siteKey, onToken }: PersonCheckProps) => {
  const holder = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = holder.current;

    if (!element) {
      return;
    }

    let widget: string | null = null;
    let gone = false;

    const forget = (): void => {
      onToken(null);
    };

    const show = (): void => {
      if (gone || !window.turnstile) {
        return;
      }

      widget = window.turnstile.render(element, {
        callback: onToken,
        "error-callback": forget,
        "expired-callback": forget,
        sitekey: siteKey,
        theme: "light",
      });
    };

    const script = scriptTag();

    if (window.turnstile) {
      show();
    } else {
      script.addEventListener("load", show, { once: true });
    }

    return () => {
      gone = true;
      script.removeEventListener("load", show);

      if (widget !== null) {
        window.turnstile?.remove(widget);
      }
    };
  }, [siteKey, onToken]);

  return <div className="min-h-16.25" ref={holder} />;
};
