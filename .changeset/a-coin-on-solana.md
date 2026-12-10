---
"kotako": patch
---

A reef can be given a coin on Solana to read. With `COIN_MINT` set, the reef asks Solana every five minutes who the coin's largest holders are and what the wallet named in `COIN_TREASURY` holds, and sends viewers what it read. It only reads what is public: it has no key and sends nothing, and none of it is told to Kotako.
