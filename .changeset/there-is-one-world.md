---
"pikku": patch
---

A request can no longer start a second, hidden copy of the world inside the one there is, with a mind and a day's budget of its own. The Agents SDK reads a longer address under `/agents/creature-agent/pikku`, or a header it keeps for itself, as the name of a child to start, and both were let through. Now the Worker passes on that one address and nothing else, the Durable Object refuses to start as the child of another, and a world that wakes takes away any copy it finds and says so in its logs.
