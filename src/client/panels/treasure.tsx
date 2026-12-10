import type { SentShell, ShellsPage } from "../../world/pages.ts";
import type { CoinOnReef } from "../../world/viewer.ts";
import { describeSol, shellAddress } from "../gifts/words.ts";
import { usePage } from "../live/use-page.ts";
import { Note } from "../shell.tsx";
import { Count, Heading, Intro, Rule, SMALL } from "./page.tsx";

/** Where anyone can look an address up for themselves. */
const EXPLORER = "https://solscan.io";

const WHOLE = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const FINE = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 });

const PERCENT = 100;

/** A share of all the coin, from 0 to 1, as so many percent. */
export const percentOf = (share: number): string =>
  `${(share * PERCENT).toFixed(2)}%`;

interface AddressProps {
  /** What the address is of, for the link to say. */
  what: string;
  address: string;
  href: string;
}

/** An address in full, to be copied, and the way to look it up. */
const Address = ({ what, address, href }: AddressProps) => (
  <p className={`${SMALL} text-ink flex flex-col items-start gap-1`}>
    <code className="bg-ink/6 ring-ink/10 rounded-lg px-2 py-1 font-mono text-[0.8125rem]/5 break-all ring-1 select-all">
      {address}
    </code>
    <a
      aria-label={`${what} on Solscan, in a new tab`}
      className="text-coral font-bold underline decoration-2 underline-offset-2"
      href={href}
      rel="noopener noreferrer"
      target="_blank"
    >
      See it on Solscan
    </a>
  </p>
);

interface HeldProps {
  coin: CoinOnReef;
}

/** What is in the treasury, once it has been read. */
const Holdings = ({ coin: { treasury } }: HeldProps) =>
  treasury === null ? (
    <p className={`${SMALL} text-ink/85`}>
      The reef has not been able to read it yet.
    </p>
  ) : (
    <dl className={`${SMALL} text-ink grid grid-cols-[auto_1fr] gap-x-4`}>
      <dt className="text-ink/70">SOL</dt>
      <dd className="font-bold tabular-nums">{FINE.format(treasury.sol)}</dd>
      {treasury.coins === null ? null : (
        <>
          <dt className="text-ink/70">Kotako&rsquo;s coin</dt>
          <dd className="font-bold tabular-nums">
            {WHOLE.format(treasury.coins)}
          </dd>
        </>
      )}
    </dl>
  );

/** The largest holders, biggest first, each by the start of its address. */
const Holders = ({ coin: { holders } }: HeldProps) => (
  <section aria-labelledby="holders" className="flex flex-col gap-1.5">
    <div className="flex items-baseline justify-between gap-3">
      <Heading id="holders">Who holds the most</Heading>
      {holders.length > 0 ? <Count>{holders.length}</Count> : null}
    </div>
    {holders.length === 0 ? (
      <p className={`${SMALL} text-ink/85`}>
        Nobody the reef has been able to read yet.
      </p>
    ) : (
      <ol className={`${SMALL} text-ink flex flex-col`}>
        {holders.map((holder) => (
          <li
            className="border-ink/10 flex justify-between gap-3 border-b py-0.5 last:border-b-0"
            key={holder.id}
          >
            <span className="font-mono text-[0.8125rem]/6">
              {holder.id}&hellip;
            </span>
            <span className="font-bold tabular-nums">
              {percentOf(holder.share)}
            </span>
          </li>
        ))}
      </ol>
    )}
  </section>
);

/** How often the page asks what shells have been sent, in real milliseconds. */
const LEDGER_MS = 60_000;

/** How much of the name a shell goes by is written out, to tell it by. */
const NAME_SHOWN = 8;

const DAY = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
  year: "numeric",
});

/** A day as the ledger writes it, which is the day it was in UTC. */
export const dayOf = (day: number): string => DAY.format(day);

/** How many shells have been sent and what they come to, in a line. */
export const countShells = ({ total, sol, shells }: ShellsPage): string => {
  const all = `${total} ${total === 1 ? "shell" : "shells"} sent, ${describeSol(sol)} in all.`;

  return total > shells.length
    ? `${all} These are the latest ${shells.length}.`
    : all;
};

interface SentProps {
  shell: SentShell;
}

/** One shell that was sent: its day, the way to look it up, and how much. */
const Sent = ({ shell }: SentProps) => {
  const name = `${shell.signature.slice(0, NAME_SHOWN)}…`;

  return (
    <li className="border-ink/10 grid grid-cols-[auto_1fr_auto] items-baseline gap-3 border-b py-0.5 last:border-b-0">
      <time
        className="text-ink/70 tabular-nums"
        dateTime={new Date(shell.day).toISOString().slice(0, 10)}
      >
        {dayOf(shell.day)}
      </time>
      <a
        aria-label={`The shell ${name} on Solscan, in a new tab`}
        className="text-coral font-mono text-[0.8125rem]/6 font-bold underline decoration-2 underline-offset-2"
        href={shellAddress(shell.signature)}
        rel="noopener noreferrer"
        target="_blank"
      >
        {name}
      </a>
      <span className="font-bold tabular-nums">{describeSol(shell.sol)}</span>
    </li>
  );
};

interface SentListProps {
  page: ShellsPage;
}

const SentList = ({ page }: SentListProps) =>
  page.total === 0 ? (
    <p className={`${SMALL} text-ink/85`}>None has been sent yet.</p>
  ) : (
    <>
      <p className={`${SMALL} text-ink/85`}>{countShells(page)}</p>
      <ol className={`${SMALL} text-ink flex flex-col`}>
        {page.shells.map((shell) => (
          <Sent key={shell.signature} shell={shell} />
        ))}
      </ol>
    </>
  );

/**
 * The reef's own record of the shells it has sent, newest first: each by
 * its day and by the name it goes by on Solana, which is the way to see it
 * there. It is what anyone could find from the wallet above, set down in
 * one place. It names no gift and no visitor.
 */
const Ledger = () => {
  const loaded = usePage<ShellsPage>("/api/shells", LEDGER_MS);

  return (
    <section aria-labelledby="sent" className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <Heading id="sent">Shells sent</Heading>
        {loaded.status === "ready" && loaded.data.total > 0 ? (
          <Count>{loaded.data.total}</Count>
        ) : null}
      </div>
      {loaded.status === "loading" ? (
        <p className={`${SMALL} text-ink/85`}>Looking&hellip;</p>
      ) : null}
      {loaded.status === "failed" || loaded.status === "missing" ? (
        <p className={`${SMALL} text-ink/85`}>
          The reef could not be asked what it has sent. Try again in a moment.
        </p>
      ) : null}
      {loaded.status === "ready" ? <SentList page={loaded.data} /> : null}
    </section>
  );
};

export interface TreasureProps {
  /** What the reef has read of its coin, or null if it has none. */
  coin: CoinOnReef | null;
}

/**
 * The page on Kotako's coin: its address, what the treasury holds, who
 * holds the most of it and, on a reef that sends shells, each shell it has
 * sent. All of it is what anyone may read on Solana, and the page only
 * shows it: nothing on it buys, sells or sends anything.
 */
export const Treasure = ({ coin }: TreasureProps) => {
  if (coin === null) {
    return <Note>Nothing is known of a coin on this reef yet.</Note>;
  }

  return (
    <div className="flex flex-col gap-5">
      <Intro stamp={null}>
        There is a coin on Solana named for Kotako, who knows nothing of it. The
        reef reads what anyone may read about it, every few minutes, and shows
        it here.
      </Intro>
      <section aria-labelledby="coin" className="flex flex-col gap-1.5">
        <Heading id="coin">The coin</Heading>
        <Address
          address={coin.mint}
          href={`${EXPLORER}/token/${coin.mint}`}
          what="The coin"
        />
      </section>
      {coin.treasuryAddress === null ? null : (
        <section aria-labelledby="treasury" className="flex flex-col gap-1.5">
          <Heading id="treasury">The treasury</Heading>
          <p className={`${SMALL} text-ink/85`}>
            The wallet the coin&rsquo;s fees go to. They pay for Kotako&rsquo;s
            mind and refill the wallet shells are sent from.
          </p>
          <Holdings coin={coin} />
          <Address
            address={coin.treasuryAddress}
            href={`${EXPLORER}/account/${coin.treasuryAddress}`}
            what="The treasury"
          />
        </section>
      )}
      <Holders coin={coin} />
      {coin.shell === null ? null : (
        <section aria-labelledby="shell" className="flex flex-col gap-1.5">
          <Heading id="shell">A shell for a kept gift</Heading>
          <p className={`${SMALL} text-ink/85`}>
            Leave Kotako a note or a picture with a Solana address, and if
            Kotako keeps it, {describeSol(coin.shell.sol)} is sent to that
            address, while the day&rsquo;s shells last. They are sent by a rule
            Kotako has no part in, from a wallet that holds only what is to be
            given away:
          </p>
          <Address
            address={coin.shell.from}
            href={`${EXPLORER}/account/${coin.shell.from}`}
            what="The wallet shells are sent from"
          />
        </section>
      )}
      {coin.shell === null ? null : <Ledger />}
      <Rule />
      <p className={`${SMALL} text-ink/70`}>
        Kotako is told none of this, and will never say what the coin is worth.
        Nothing here is advice to buy anything.
      </p>
    </div>
  );
};
