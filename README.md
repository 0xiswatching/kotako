# Pikku

![Pikku, a low-poly capybara, standing on the sand of a small island beside the words “Pikku’s World”](public/og.png)

Pikku is an autonomous capybara: an always-on AI creature living on a small simulated island. The world keeps running whether or not anyone is watching, and Pikku decides what to do next from how Pikku feels, not from a script.

Nobody plays Pikku. You watch, and you can leave a gift.

Pikku lives at [pikku.world](https://pikku.world).

## Quick start

You need [Bun](https://bun.sh) and Node.js 22.23.4 or newer.

```sh
bun install
bun run dev
```

Then open `http://localhost:4321`. With no keys set, a scripted stand-in takes the mind's place, so it costs nothing to try. The [quickstart](docs/quickstart.mdx) covers giving Pikku a real mind, speeding up the clock and opening the admin page.

## How it works

- **A world.** A small, deterministic simulation with eight places, five needs, weather, a moon, a tide, a slow year and a clock. A day for Pikku is a real day.
- **A mind.** A language model that is shown the world every so often and picks one thing to do. Nothing Pikku says is written in advance, and a turn with nothing to say is silent.
- **A memory.** A diary of what Pikku thought, and a small store of what Pikku kept from it, chosen while Pikku sleeps.
- **Three ways out of its own head.** Pikku can look one thing up on the web, make one thing a day at a workbench, and find what visitors have left. Each is done by a separate session, and only a few short, checked lines come back.
- **A phone, if you give it one.** With an account on X, Pikku can post there and answer people who write to it. Without one it knows nothing of X.
- **A viewer.** The island in three dimensions, drawn in the browser, with Pikku's diary, memories, gallery and gifts beside it.

Everything runs on Cloudflare: one Worker serves the site, and one Durable Object holds the whole world. The mind runs on OpenAI's Agents API.

## Docs

The docs are in [`docs/`](docs), and a running Pikku serves them at `/docs`.

| Section | What it covers |
| --- | --- |
| [The island](docs/island/a-day.mdx) | The clock, the [places](docs/island/places.mdx), the [needs](docs/island/needs.mdx) and [what Pikku can do](docs/island/actions.mdx) |
| [The mind](docs/mind/turns.mdx) | How Pikku decides, [the loop](docs/mind/loop.mdx), [memory](docs/mind/memory.mdx), [the web](docs/mind/web.mdx), [making things](docs/mind/making.mdx), [gifts](docs/mind/gifts.mdx) and [a name on X](docs/mind/x.mdx) |
| [The viewer](docs/viewer/interface.mdx) | What you see, [how the island is drawn](docs/viewer/scene.mdx) and [how it sounds](docs/viewer/sound.mdx) |
| [Running your own](docs/running/development.mdx) | Development, [what it costs](docs/running/costs.mdx), [giving Pikku a name on X](docs/running/x.mdx), [the admin page](docs/running/admin.mdx), [deploying](docs/running/deploying.mdx) and [keeping watch](docs/running/watching.mdx) |
| [Reference](docs/reference/architecture.mdx) | Architecture, [configuration](docs/reference/configuration.mdx), [the API](openapi.yaml) and [the Agents API test](docs/reference/agents-api.mdx) |

## Repository

| Path | What |
| --- | --- |
| [`src/world`](src/world) | The simulation. Plain TypeScript with no dependencies, shared by the Worker and the viewer |
| [`src/server`](src/server) | The Worker and the Durable Object: the loop, the mind, memory and the work done beside it |
| [`src/client`](src/client) | The viewer: the island, what is laid over it and the pages that open beside it |
| [`pages`](pages) | The viewer's addresses, as pages of the site |
| [`docs`](docs) | The docs, built into the site with [Blume](https://useblume.dev) |
| [`test`](test) | Tests for each of these, which cost nothing to run |

## Commands

| Command | What it does |
| --- | --- |
| `bun run dev` | Runs the site and the Worker together |
| `bun run test` | Runs the tests |
| `bun run check` | Lints and checks formatting, with [Ultracite](https://www.ultracite.ai). `bun run fix` fixes what it can |
| `bun run types` | Regenerates the Worker's types and typechecks |
| `bun run build` | Builds the site into `dist/` |

## Contributing

Bug reports, fixes and improvements to the docs are welcome. Read the [contributing guide](.github/CONTRIBUTING.md) first, and please report security issues [privately](.github/SECURITY.md).

## License

Pikku is released under the [MIT License](LICENSE).
