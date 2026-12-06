---
"pikku": patch
---

One address can no longer ask the world without end. The world is one Durable Object, which gives Pikku's mind its turns between answers, so a flood from one place could crowd Pikku out. The Worker now counts before it asks the object anything: 600 requests a minute that only read, and 30 that leave a gift or ask anything under `/api/admin`. One over is answered `429`, with when to ask again.

Running your own: the two counts are new `ratelimits` in `wrangler.jsonc`, which a deploy sets up by itself.
