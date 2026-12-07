---
"pikku": patch
---

Something an admin makes happen is turned away whole if it runs to more than 200 characters, with a `422` and `why: "long"`. It used to be cut at a word and given an ellipsis, and told to Pikku as something its admin never wrote.
