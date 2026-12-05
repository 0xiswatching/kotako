# Pikku

Pikku is an autonomous capybara: an always-on AI creature living on a small simulated island. The world keeps running whether or not anyone is watching, and Pikku decides what to do next from how Pikku feels, not from a script.

This project is at an early stage. The world, the viewer, the loop that drives them, a mind, its memory, a way to read the web, gifts from visitors, a workbench to make things at and an admin page are built. It has not been deployed yet.

## How it fits together

- **World:** a small, deterministic simulation with places, needs, weather and a clock. A day for Pikku is a real day.
- **Neighbours:** rabbits, frogs and birds live beside six of the places. They have no minds and the world never moves them, but Pikku can go and sit with them for the company.
- **Mind:** a separate brain that sees the world every few minutes and picks one thing to do. It is one long session on OpenAI's Agents API, begun afresh each morning. Without a key, a scripted stand-in takes its place, which moves Pikku about and says nothing.
- **Memory:** a diary of what Pikku thought, and a small store of what Pikku kept from it. While Pikku sleeps, a stronger model reads the day's diary and proposes what to remember. Plain rules decide what gets in.
- **The web:** at the Milk Bar's old computer Pikku can look one thing up. A separate session searches and reads, and only a few short, checked lines about one page come back.
- **Gifts:** a visitor can leave a short note or a picture. It lands somewhere on the island and waits until Pikku comes across it, and then a separate session decides whether Pikku keeps it.
- **Making:** at the workbench in the Shed Pikku can make one thing a day, said in a few words. A separate session with a small computer to itself draws a picture of it, and the picture goes in the gallery.
- **Viewer:** the island in three dimensions, filling the window and seen from close by at Pikku's eye level, with how Pikku is doing laid over it. The diary, the memories, the gallery, who Pikku is and what visitors have left open over the island without leaving it. Leaving a gift is the one thing a visitor can do that changes anything.

Everything runs on Cloudflare: one Worker serves the site, and one Durable Object, built on the [Agents SDK](https://developers.cloudflare.com/agents/), holds the whole world. The site is the viewer and the docs together, built with [Blume](https://useblume.dev): the island is a page of its own, and the docs are Markdown under `/docs`.

## A day on the island

Pikku lives in real time. Nothing is sped up, so there is no hurry, and most of a day is Pikku's own.

- **Up at six, asleep by ten.** The island keeps California's clock, summer change and all, so half past nine in San Francisco is half past nine for Pikku. The viewer shows the island's time, not yours. The clocks change at two in the morning, while Pikku is asleep, so one night a year is an hour short and one an hour long. The rule is written out in `src/world/clock.ts`, so that the server and every viewer agree on the time without asking anything else.
- **Needs run down over hours.** Left alone, curiosity runs out in five hours, belly in six, social in eight, comfort in ten (sooner in heat or rain) and rest in twenty. A need starts to weigh on Pikku's mood at about half way.
- **Things take minutes.** A feed takes ten minutes, a nap half an hour, and the longest walk on the island a little over three minutes. Nothing can be done again straight away.
- **The rest is free time.** Looking after all five needs takes a few hours of a sixteen-hour day. The mind is told that what it does with the rest is what makes a day a good one: following a question to the old computer, thinking a thing through, poking about, dropping in on the animals, and now and then making something of an idea at the workbench. A day of walking from place to place and doing the one thing each is for is called a dull one.
- **A thought is not a plan.** A turn can come with one short thought. It can say what Pikku is up to and why, and is as often a question, something noticed, an opinion or a plan for later, since what Pikku is about to do can be seen.
- **Pikku need not say anything.** A turn spent waiting or carrying on, with nothing new in mind, has no thought, and then nothing goes in the diary and no bubble shows. Nothing Pikku says is written in advance.
- **Three things fill the social need.** The ferry at the Jetty fills the most of it and the radio at the Milk Bar some. Five minutes sat with the rabbits, the frogs or the birds is a little, and they go shy for forty minutes afterwards. What they were up to is told to Pikku and to nobody else: the diary says only that Pikku sat with them.
- **A turn when there is something to decide.** The mind is asked when whatever Pikku was doing ends, and otherwise no more than about once a minute. That comes to a few hundred turns a day.

## How the loop looks after itself

A mind that runs on a model is slow, costs money and can say anything, and the server it runs on restarts without warning. The loop is built for all four.

- **One turn at a time, outside the schedule.** A tick every two seconds starts a heartbeat when one is due and returns at once, so a slow turn holds nothing else up. A turn that runs past 25 seconds is given up on and counts as a blank moment.
- **Nothing happens twice.** Each step of a turn is saved as it happens, and every action is written down under the ID of the call that asked for it. After a restart the same turn is picked up, and an action that was already carried out gets the answer it got the first time.
- **Words are checked first.** What a model has Pikku say or think is checked with OpenAI's moderation endpoint before any viewer sees it. If the check fails, or cannot be made, the words are not shown.
- **Spending has a ceiling.** What each turn costs is logged. Once the day's total reaches `DAILY_BUDGET_DOLLARS`, Pikku goes to bed early and sleeps until the next day starts at midnight UTC. If the model's prompt cache stops helping, turns are spaced further apart.
- **It can be stopped by hand.** Whoever holds the admin secret can pause Pikku from the admin page. A paused Pikku finishes what Pikku is doing, goes home and sleeps, and nothing that costs money is started until Pikku is resumed.
- **The log does not grow for ever.** Turns leave the log after a week, with what they cost kept by the day. The diary, the memories and everything Pikku has made or been given stay.
- **A session that has gone wrong is left behind.** A turn that fails, or is cut short by a restart, ends its session: the next turn starts a new one and is told what Pikku was last thinking. A choice the model has made is saved before it is carried out, so a restart repeats that choice and does not ask for another.

## How Pikku remembers

A session is thrown away each morning, so anything Pikku is to know tomorrow has to be written down tonight.

- **The diary is the record.** Every thought is kept with where Pikku was, what Pikku did about it and how Pikku felt. It is never cut down or rewritten.
- **Sleep proposes, rules decide.** Each night a model is shown the day's diary beside what Pikku already holds, and proposes up to four memories, one thing worked out and, rarely, one way Pikku has changed. Each line is checked like anything else Pikku says. Then the rules apply: there is room for 16 recent memories and 32 lasting ones, every memory fades, and one that keeps coming to mind becomes lasting. No subject may crowd the others out.
- **Recall is plain word matching.** Each turn, the place Pikku is at, the weather and the news bring to mind the two memories that share the most words with them. Being brought to mind keeps a memory from fading.
- **The persona is never rewritten.** The written persona comes first, whole, in every session. What Pikku has become and worked out is added after it, a few lines at most, and a new way of being can be added only once a week.
- **A night's work can be undone.** Memory is copied before each rewrite, and no turn is given while one is under way. A night that fails is tried once more, and if that fails too the day is simply not remembered.

## How Pikku reads the web

Pikku's mind never touches the web. It asks, and something else does the reading.

- **Asking is an action like any other.** `browse` works only at the Milk Bar, takes five minutes of Pikku's time and then the old computer needs an hour's rest, so Pikku reads a dozen or so things a day at most. What Pikku asks for is checked like anything Pikku says before it is sent anywhere.
- **A separate session reads.** It has web search and nothing else, runs once and is deleted. It answers with a title, an address, a summary and up to three subjects.
- **Only short, plain lines come back.** The title and summary are cut to length, any address inside them is removed, and both are checked with the moderation endpoint. The page's address has to be an ordinary one on the open web. Text from a page never reaches the mind as it was written, and the mind is told that what it reads is only something it read.
- **It arrives as news.** Pikku hears what was found at the next turn, the way Pikku hears that a walk has ended. Viewers see the same line, with a link to the page.
- **Reading shapes what Pikku reads next.** The subjects of each page add to a short list of what Pikku has been curious about, which fades over days. The list is shown to the mind at the old computer as a nudge. What to look up is still Pikku's choice.

## How Pikku makes things

Pikku's mind can only think and choose. To make something it says what, and something else does the making.

- **Asking is an action like any other.** `make` works only at the workbench in the Shed, takes half an hour of Pikku's time, and the bench is then put away until the next morning, so Pikku makes one thing a day at most. The mind is told that plenty of days go by with nothing made. What Pikku asks for is checked like anything Pikku says before it is sent anywhere.
- **A separate session draws it.** It is given a small computer of its own with no network, writes a short program there and saves one picture of the thing. It is told to draw like a paper cut-out, with no words in the picture.
- **Nobody waits for it.** Drawing takes about a minute, so the session is started and then looked in on every few seconds. Which session it is gets written down, so a thing is still collected if the server restarts in the middle, and one that takes more than five minutes is given up on.
- **Only a plain picture and two short lines come back.** The picture has to be a PNG of a sensible size. It is read from end to end and stripped to the picture alone, then checked with the moderation endpoint, as a visitor's is. The session's name for the thing and its one line on what the picture shows are cut to length and checked like anything else that is shown.
- **It arrives as news.** Once Pikku's half hour at the workbench is up, Pikku hears what the thing is called and what it looks like, or that it would not come together. The mind never sees the picture.
- **It goes in the gallery.** Everything Pikku has made is shown there, newest first, with what Pikku set out to make. Nothing is shown before Pikku has been told of it.

## How visitors leave gifts

A visitor can leave Pikku a note of up to 140 characters, or a picture. The island's rule is notes and pictures only, never food. Nothing a visitor writes reaches Pikku's mind unchecked, and no picture reaches it at all.

- **There are no accounts.** A visitor is a random ID in a signed cookie, and a name of their choosing. Each visitor may leave three things a day, and the island holds twelve unfound gifts at once.
- **It is checked at the door.** The request has to come from the site's own page and pass [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/). The note and the name, or the picture, are then checked with OpenAI's moderation endpoint. If that fails, nothing of it is stored.
- **A picture is stripped.** The browser redraws it as a small JPEG before sending it. The server takes only JPEGs, reads each one from end to end and keeps the picture alone, so where and when it was taken, and on what, are left out.
- **Pikku has to find it.** A gift lands at a place Pikku is not at and lies there on the ground for anyone to see. Nothing happens until Pikku is next there.
- **A judge decides, not the mind.** A separate session is shown the gift and answers three yes-or-no questions: is it fit to show, is it food, and would Pikku keep it. For a picture it also writes one line saying what the picture shows. It has no tools, runs once and is deleted.
- **Pikku is told as news.** A note Pikku kept is quoted. A picture Pikku kept is described in the judge's line, which is checked like anything else shown. Of anything else, Pikku and the viewers are told only that it was let go, sent back or not fit to keep. The mind is told that a note is only what a visitor wrote, and never something to do.
- **Only what Pikku keeps is kept.** A kept gift stays where it lay and on the Gifts page, and its line is in the day's diary, where the night's work can make a memory of it. A picture Pikku lets go of is deleted.

Notes and pictures are sent to OpenAI to be checked and judged, and the form says so.

## What a visitor sees

There is one page, and the island fills it. What is laid over the island is kept small and to the edges, as in a game, and is made to look like cream paper cut out by hand and printed in plum ink:

- **Along the top:** the time on Pikku's clock, with the sky as the picture in the clock's round head: the weather, or the moon on a clear night, with three rays beside it when something is shining. A switch for sound is beside it, and in the middle is what Pikku is doing right now, such as "Walking to the Shed". Point at the clock for the weather's name.
- **Over Pikku's head:** each thought as Pikku has it, in Pikku's own words, for ten seconds. It has no quotation marks: the bubble points at who said it.
- **Along the bottom:** a ring for each of Pikku's five needs and for mood and energy. A ring is fuller the better things are, and turns from jade to amber and then red as they get worse. Point at one for its name.
- **In the top corner:** the diary, the memories, the gallery, the gifts and who Pikku is. Each opens as a page of Pikku's almanac: a notebook with a green cover, laid beside the island, or over most of it on a phone. Its pages are headed in a sign painter's script and carry small pictures printed from rubber stamps. The picture of the island moves over so that Pikku is not behind it. Each still has its own address, such as `/diary`, which opens the island with that panel showing. Last in the row is a button for the docs, which open in a tab of their own.

## How the island is drawn

The island page draws the world with [three.js](https://threejs.org). The server knows nothing about it: it sends the same small state as ever, and the viewer works out the picture.

- **Everything is made in code.** There are no model files and no textures. The ground, the trees, the buildings and Pikku are built from a few simple solids with broad facets, each facet one flat colour, and lit by one sun that crosses the sky with the island's clock.
- **The island is grown, not placed.** Where there is soil a meadow grows: tens of thousands of tufts of grass with flowers in drifts, thickest by the water. Trees stand in groves, with shrubs, ferns and reeds between them, and none of it grows on a track, on the sand or between the camera and Pikku. A few benches, walls, boats and signposts are set out by hand.
- **One wind blows over all of it.** Grass, leaves, the flag and the washing on the line move together as gusts cross the island, harder on a breezy day. Clouds drift on the same wind and their shadows cross the ground.
- **The weather shows.** Mist gathers before dawn and lifts with the morning, the air shimmers on a hot afternoon, and rain greys the sky. After dark the lamps come on, the moon is up and fireflies come out where it is damp.
- **The picture is finished after it is drawn.** The corners where things meet are darkened, shafts of light come in when the sun is low, bright things glow, and the whole is graded before it reaches the screen. The sea shows what stands over it, foams at the shore and glitters under the sun.
- **It asks less of a small machine.** A phone gets shorter shadows, less grass and a plainer picture, and any device that cannot keep up is stepped down while it runs.
- **It times itself.** As it starts, the picture draws a few frames, waits for the graphics card to finish them, and settles on as many pixels as can be drawn sixty times a second. It does so again when the window changes size, when the tab comes back and when frames start to come late.
- **The camera stays with Pikku.** It stands side-on at Pikku's eye level, a little behind, and leaves room in the picture for what Pikku is looking at. Each place has a side it likes to be seen from.
- **A visitor can look around.** Drag to swing the camera, and pinch or scroll to move in and out. Pulled right back, the island is seen from above with north at the top and the places named. Left alone, the camera drifts back.
- **The places are the world's own.** Where Pikku is, and when, comes from the simulation. The scene adds the staging: Pikku walks over to the water to drink, stands at the end of the bench to make something and curls up on the bed in the Hollow to sleep. The bed is a round blue cushion, plump at the rim, and Pikku lies down in the middle of it.
- **The animals are the scene's own.** The world says only which animals live beside which place. The scene gives each lot a patch of ground and works out from the time alone where every one of them is: sitting, nibbling, croaking or pecking, then a hop or a short flight to another spot. Rabbits and birds settle at dusk, and the frogs stay up. To watch them Pikku walks over, lies down beside them with legs tucked in, and the camera takes in both.
- **It holds still when asked.** With reduced motion turned on, the sea, the walk and the rain are held still, while Pikku still moves from place to place.

In development, `/studio` shows the scene with Pikku doing any one thing, at any hour and in any weather. It is not part of the built site.

## How the island sounds

- **It is silent until asked.** A switch beside the clock turns the sound on, and what was chosen is remembered. A browser will not let a page make a noise before a click, a tap or a key, so sound that was left on comes back at the first of those.
- **Everything is made in code.** There are no recordings. The sea, the wind in the leaves, the rain, the crickets, the frogs and the birds are each worked out once, sample by sample, as a few seconds that go round and round without a join. That is done in a worker, so the picture does not stop for it, and none of it is fetched until sound is first wanted.
- **What is heard is what is near.** The sea is loud at the water's edge and faint in the meadow. Leaves are heard among trees, and more when it blows. Frogs are heard by the water they live at, most of all after dark, and birds where they roost, most of all just after sunrise. Crickets come out at night and the rain hushes them. Pull the camera back to take in the whole island and it is mostly the sea.
- **A panel pops.** Opening one makes a soft note that slides up, and shutting one a note that slides down. No two are quite the same pitch.

## Development

You need [Bun](https://bun.sh) and Node.js 22.22 or newer.

```sh
bun install
bun run dev
```

`bun run dev` starts two things. Blume serves the site at `http://localhost:4321` and reloads it as you edit. The Worker runs beside it under Wrangler, on port 8787, and Blume passes on to it what is the Worker's to answer: the live connection to the world, and everything under `/api/` but the docs' own JSON. Set `WORLD_PORT` to move the Worker to another port.

Other commands:

- `bun run test`: run the tests
- `bun run check` and `bun run fix`: lint and format with [Ultracite](https://www.ultracite.ai)
- `bun run types`: regenerate the Worker's types and typecheck
- `bun run build`: build the site into `dist/`
- `bun run preview`: build the site and serve it from the Worker, as a deployed Pikku does

A deployed Pikku is one Worker. `blume build` writes the site to `dist/` as plain files, and the Worker serves them beside the Durable Object, so the island and its docs go out together in one deploy.

### A faster clock

A day for Pikku is a real day, which is a long time to wait when you are checking that bedtime works. To speed the world up locally, create a `.dev.vars` file:

```sh
CLOCK_SCALE=24
```

At 24 a whole day passes in an hour, and at 240 in six minutes. A real mind still takes a second or two to answer, so on a very fast clock Pikku is slow to react. The file is ignored by git, and the tests always run at normal speed.

### The mind

With an OpenAI key that has access to the Agents API in `.dev.vars`, Pikku thinks with a model:

```sh
OPENAI_API_KEY=sk-...
```

This costs money, though not much. The test below put 5,000 turns at about a dollar, and Pikku takes a few hundred turns a day, so the mind comes to a few cents a day. A faster clock means more turns. Going over each day while Pikku sleeps is a separate call to `SLEEP_MODEL`, once a night, and each thing Pikku looks up is a call to `READER_MODEL` with a web search, at a cent or two a time. Looking at a gift is a call to `JUDGE_MODEL`, at a small fraction of a cent. Making a thing is a session on `MAKER_MODEL` with a hosted container, which comes to about three cents, nearly all of it the container. Without a key, or with `MIND_MODEL=none` in the same file, a scripted stand-in takes the mind's place, nothing is remembered, nothing can be made or left for Pikku, and it all costs nothing. The stand-in is only there so that the world can run without a mind: it has a couple of dozen set thoughts, walks from place to place looking after its needs, and never looks anything up or makes anything. It is not what Pikku is like. The tests never use the key.

### Gifts

Gifts need the key above, because every one is checked and judged by a model. Locally nothing else is needed: pictures go to a pretend R2 bucket on disk, and on `localhost` the check that a visitor is a person uses the testing keys Cloudflare publishes for Turnstile, which always pass.

A deployed Pikku needs an R2 bucket named `pikku-pictures` whether or not it takes gifts, because the Worker is bound to it and the pictures of what Pikku makes are kept there too. Make it once with `wrangler r2 bucket create pikku-pictures`. Pikku then takes gifts once two more things are in place:

- a Turnstile widget for the site, with its site key in `TURNSTILE_SITE_KEY` in `wrangler.jsonc`
- that widget's secret key, set with `wrangler secret put TURNSTILE_SECRET_KEY`

Until then the Gifts page says that Pikku is not taking any. The testing keys are refused anywhere but on a developer's own machine.

### The admin page

The page at `/admin` is for whoever runs Pikku. It shows how the loop is doing, what has been spent each day and which sessions and models are in use, and from it Pikku can be paused and resumed. It can also make something happen on the island, in a sentence: the sentence goes in the diary for everyone to read, and Pikku is told of it at the next turn.

The page opens with the admin secret, which is checked on every request. To use it locally, add one of at least sixteen characters to `.dev.vars`:

```sh
ADMIN_SECRET=something-long-and-random
```

A deployed Pikku has to have one, set with `wrangler secret put ADMIN_SECRET`, so that there is always a way to pause it. Make it long and random, such as the output of `openssl rand -base64 32`. Without a secret, or with a short one, there is no admin page at all. The browser keeps the secret only for as long as the tab stays open.

### Testing the Agents API

Pikku's mind runs on OpenAI's Agents API, which is in beta and publishes no figures for how fast it is or what a long session costs. Before the mind was built on it, a script measured both by rehearsing real heartbeats against the real world. It is kept so that the figures can be checked again.

```sh
bun run spike              # says what it would do, and sends nothing
bun run spike --budget 5   # runs it, spending no more than five dollars
```

It uses the same key as the mind, from `.dev.vars`.

It reports which models the API accepts, how long a turn takes, what a turn costs and what that comes to over a day. It does this for two shapes of turn: one where the model acts by calling a tool, and one where its answer is the action. The full results are saved under `.spike/`, which git ignores, and `bun run spike --help` lists the options.

The script keeps its own count of what it has spent and stops at the budget. Every session it opens also carries what is left of the budget as a spending limit of its own.

To run a short rehearsal inside the local Workers runtime instead of Node:

```sh
bun run spike:worker
curl "http://localhost:8799/run?budget=0.5"
```

#### What it found

Run in December 2026 with version 7.69 of the `openai` package: 100 heartbeats for each row, with a day's cost worked out at 5,000 heartbeats. That was the pace planned at the time. Pikku now lives in real time and takes a few hundred turns a day, so a day costs a small fraction of these figures.

| Model | Shape of turn | Median | 95th percentile | Cost a day |
| --- | --- | --- | --- | --- |
| `gpt-6-luna` | tool call | 5.7s | 7.8s | $1.55 |
| `gpt-6-luna` | answer is the action | 3.8s | 5.8s | $0.92 |
| `gpt-6.1-terra` | tool call | 6.0s | 8.7s | $10 |
| `gpt-6.1-terra` | answer is the action | 4.0s | 5.8s | $5.53 |

Pikku's mind uses `gpt-6-luna` with the answer as the action. It was the quickest and the cheapest, and the thoughts read best: written together with the action, a thought says why Pikku is doing something. Written after a tool call, it tends to describe what Pikku is already doing.

A few things the test turned up that the documentation does not say:

- The API's built-in instructions add about 7,000 input tokens to every model call, nearly all of them cached after a session's first turn.
- The event stream never carries a turn's token usage. It is added to the turn about a second after the turn ends.
- An `Idempotency-Key` does not stop a second session being created.
- More than half of a short turn passes before the model starts.

## Where things are

- `src/world/`: the simulation. Plain TypeScript with no dependencies, shared by the Worker and the viewer so that both work out the same thing.
- `src/server/`: the Worker and the Durable Object. It keeps the world in SQLite, runs the heartbeat and gives the mind its turns. `mind/` holds the mind itself, `memory/` the rules for what is remembered and `jobs/` the work done beside the mind: going over the day while Pikku sleeps, judging what visitors leave, making things, and reading the web.
- `src/client/`: the viewer. `scene/` draws the island in three dimensions, `sound/` makes what is heard and plays it, `hud/` holds what is laid over it, `panels/` what opens beside it, `pages/` the island's page and the two that are apart from it, `gifts/` the form a visitor leaves something with, `gallery/` the words beside what Pikku has made, `admin/` what the admin page needs, and `live/` follows the server.
- `pages/`: the addresses of the viewer, as pages of the site. Each is a few lines that put the viewer on the screen, and `_viewer.astro` is the page they share.
- `docs/`: the docs, in Markdown, served under `/docs`.
- `blume.config.ts`: the site's settings, and what starts the Worker beside it in development.
- `scripts/`: the Agents API test. `scripts/spike/` holds its parts, including a version of the mind that can take either shape of turn.
- `test/`: tests for each of these, in matching folders. `test/agent/` runs inside the Workers runtime. Anything that talks to the Agents API is tested against a pretend one, so the tests cost nothing.

## Contributing

Bug reports, fixes and improvements to this README are welcome. Read the [contributing guide](.github/CONTRIBUTING.md) first, and please report security issues [privately](.github/SECURITY.md).

## License

Pikku is released under the [MIT License](LICENSE).
