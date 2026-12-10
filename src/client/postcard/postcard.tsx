import { useEffect, useRef, useState } from "react";

import { FOCUS } from "../hud/surface.ts";
import { CARD } from "./draw.ts";
import { describeCard, fileNameOf, postOf, xPostFor } from "./line.ts";
import type { CardLine } from "./line.ts";
import { CARD_TYPE, printCard } from "./print.ts";

/** How printing a card has gone so far. */
type Printed =
  | { status: "printing" }
  | { status: "ready"; file: File; address: string }
  | { status: "failed" };

/**
 * Prints a card of a line, and keeps it for as long as the line is the
 * one asked for. The address is one the browser makes up for the picture,
 * and is given back when the card is done with.
 */
const usePrinted = (line: CardLine): Printed => {
  const [printed, setPrinted] = useState<Printed>({ status: "printing" });

  useEffect(() => {
    let address: string | null = null;
    let wanted = true;

    const print = async (): Promise<void> => {
      const picture = await printCard(line);

      if (!wanted) {
        return;
      }

      if (picture === null) {
        setPrinted({ status: "failed" });

        return;
      }

      const file = new File([picture], fileNameOf(line), { type: CARD_TYPE });
      address = URL.createObjectURL(file);
      setPrinted({ address, file, status: "ready" });
    };

    print();

    return () => {
      wanted = false;

      if (address !== null) {
        URL.revokeObjectURL(address);
      }
    };
  }, [line]);

  return printed;
};

/**
 * Whether this browser can hand a picture to another app, as a phone's
 * does. Most on a desk cannot, and there the picture is saved.
 */
export const canShare = (file: File): boolean =>
  "canShare" in navigator && navigator.canShare({ files: [file] });

/** A button of the sheet's: the one to press first is filled in. */
const KEY = `rounded-full px-4 py-1.5 text-base/7 font-bold sm:text-sm/6 ${FOCUS}`;
const FILLED = `${KEY} bg-ink text-paper-bright hover:bg-ink/85`;
const LINED = `${KEY} border-ink/60 text-ink hover:bg-ink/8 border-[1.5px]`;

interface WaysProps {
  line: CardLine;
  file: File;
  address: string;
}

/**
 * What can be done with a card: handed to another app where the browser
 * can do that, saved, and a post begun on X with the line already in it.
 * X takes no picture from a link, so the picture is the visitor's to add.
 */
const Ways = ({ line, file, address }: WaysProps) => {
  const site = location.origin;

  const share = async (): Promise<void> => {
    try {
      await navigator.share({ files: [file], text: postOf(line), url: site });
    } catch {
      // Whoever shut the sheet their phone offered has changed their mind.
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {canShare(file) ? (
          <button className={FILLED} onClick={share} type="button">
            Share
          </button>
        ) : null}
        <a
          className={canShare(file) ? LINED : FILLED}
          download={file.name}
          href={address}
        >
          Save the picture
        </a>
        <a
          aria-label="Post on X, in a new tab"
          className={LINED}
          href={xPostFor(line, site)}
          rel="noopener noreferrer"
          target="_blank"
        >
          Post on X
        </a>
      </div>
      <p className="text-ink/70 text-sm/5 text-pretty">
        X takes a picture only from you: save this one, then add it to the post.
      </p>
    </>
  );
};

export interface PostcardProps {
  /** The line of Kotako's the card is of. */
  line: CardLine;
  onClose: () => void;
}

/**
 * A postcard of one line of Kotako's, on a sheet over everything else: the
 * card as it will be saved, and what can be done with it. The words on the
 * card are Kotako's own, as the mind wrote them. The sheet's are the
 * page's.
 */
export const Postcard = ({ line, onClose }: PostcardProps) => {
  const sheet = useRef<HTMLDialogElement>(null);
  const printed = usePrinted(line);

  // It is opened as a browser opens a sheet over a page, which keeps the
  // keyboard inside it. It is opened once: an effect may be run again, and
  // shutting it there would tell whoever opened it that it had been shut.
  useEffect(() => {
    if (sheet.current?.open === false) {
      sheet.current.showModal();
    }
  }, []);

  return (
    <dialog
      aria-labelledby="postcard-title"
      className="bg-paper text-ink backdrop:bg-ink/70 m-auto w-[min(40rem,calc(100vw-1.5rem))] max-w-none rounded-[1.6rem] p-5 shadow-[0_18px_40px_-24px_rgb(15_35_22/0.6)] sm:p-6"
      onClose={onClose}
      onKeyDown={(event) => {
        // The sheet shuts itself at Escape, and the page under it stays
        // open: the key goes no further than here.
        if (event.key === "Escape") {
          event.stopPropagation();
        }
      }}
      ref={sheet}
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2
            className="font-display text-[1.3125rem]/[1.2] font-bold text-balance sm:text-[1.5rem]/[1.2]"
            id="postcard-title"
          >
            A postcard from the reef
          </h2>
          <button className={LINED} onClick={onClose} type="button">
            Close
          </button>
        </div>
        {printed.status === "printing" ? (
          <output className="bg-ink/6 text-ink/70 grid aspect-video place-items-center rounded-xl text-base/7 sm:text-sm/6">
            Printing&hellip;
          </output>
        ) : null}
        {printed.status === "failed" ? (
          <output className="text-ink/85 block py-6 text-base/7 text-pretty sm:text-sm/6">
            This browser could not print the card. The line is in the diary all
            the same.
          </output>
        ) : null}
        {printed.status === "ready" ? (
          <>
            <img
              alt={describeCard(line)}
              className="outline-ink/15 h-auto w-full rounded-xl outline-1 -outline-offset-1"
              height={CARD.height}
              src={printed.address}
              width={CARD.width}
            />
            <Ways address={printed.address} file={printed.file} line={line} />
          </>
        ) : null}
      </div>
    </dialog>
  );
};
