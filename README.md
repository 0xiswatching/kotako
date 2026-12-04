# Pikku

Pikku is an autonomous capybara: an always-on AI creature living on a small simulated island. The world keeps running whether or not anyone is watching, and Pikku decides what to do next from how Pikku feels, not from a script.

This project is at an early stage. The world and the viewer are being built first, and the mind comes after.

## How it fits together

- **World:** a small, deterministic simulation with places, needs, weather and a clock. One real hour is one day for Pikku.
- **Mind:** a separate brain that sees the world every few seconds and picks one thing to do.
- **Viewer:** a 2D top-down map with live panels. It only renders; it can't change anything.

Everything runs on Cloudflare: one Worker serves the viewer, and one Durable Object, built on the [Agents SDK](https://developers.cloudflare.com/agents/), holds the whole world.

## Development

You need [Bun](https://bun.sh) and Node.js 22.22 or newer.

```sh
bun install
bun run dev
```

Other commands:

- `bun run build`: build the Worker and the viewer into `dist/`
- `bun run check` and `bun run fix`: lint and format with [Ultracite](https://www.ultracite.ai)
- `bun run types`: regenerate the Worker's types and typecheck
