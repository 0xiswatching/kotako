---
"pikku": patch
---

`GET /api/diary` no longer answers with today's diary for a `day` that is not a day. `?day=abc`, `?day=0` and `?day=1.5` are now a `404`, as a day that has not come yet is.
