---
"pikku": patch
---

The admin page no longer keeps the admin secret in the tab's storage. It is held in the page's memory while the page is open and written down nowhere, so a page that is loaded again asks for it again. A password manager can fill it in.
