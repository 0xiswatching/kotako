---
"kotako": patch
---

Kotako's mind and the jobs beside it now run on Claude. The mind and the making of a thing are sessions on Claude Managed Agents, and going over the day, judging a gift, reading the web and checking what is shown are each one question to Claude's Messages API. The key is `ANTHROPIC_API_KEY`, in place of `OPENAI_API_KEY`, and the models are named in `wrangler.jsonc` as before: `claude-haiku-5-5` for the mind, the reader, the judge and the maker, and `claude-sonnet-5-5` for going over the day. Checking what is shown is now a paid question to a small model, counted in the daily limit.
