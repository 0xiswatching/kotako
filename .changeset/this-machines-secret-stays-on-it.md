---
"pikku": patch
---

The admin commands only ask a Pikku that is not on this machine when given `--live`. Without it, an address from `--to`, `PIKKU_URL` or a file was asked with the secret in `.dev.vars`, so that secret could be sent somewhere it was never meant for, and a command meant for the Pikku beside you could reach the deployed one. A secret with a line break in it is also turned away before anything is sent, as what fails to send it could print it.

Running your own: `bun run admin <command> --to https://…` now needs `--live` as well, and reads the secret from `.env.live` or the environment.
