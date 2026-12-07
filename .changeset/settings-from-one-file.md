---
"pikku": patch
---

Running your own: the world on your machine takes its settings from `.dev.vars` and nowhere else. With no `.dev.vars`, Wrangler fell back to a `.env` file and to the shell, so a key meant for something else could start the real mind and spend money. `bun run dev` and `bun run preview` now turn that off.
