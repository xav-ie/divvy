---
"divvy": patch
---

Requests turned away before their body is read (a bad MCP token) end cleanly instead of logging a workerd stream error.
