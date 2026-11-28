---
"divvy": patch
---

Pages check what the server sends back before using it: an answer in a shape
an open page doesn't expect (after an update) says to reload the page instead
of showing wrong or empty values.
