---
"pikku": patch
---

Only leaving a gift and asking under `/api/admin` count against the smaller of the two limits on how often one address may ask, as the docs have always said. Any request that was not a `GET` did, so a `HEAD` or a stray `POST` used up what a visitor had for leaving a gift.
