---
description: "Terminal commands: verify against the installed CLI or current docs before handing them to the user"
alwaysApply: true
---
# Terminal commands — verify before you give them

*Founder instruction, 2026-12-04, after an unverified command failed twice in PowerShell.*

Before giving the user ANY terminal command — one they will type, or one you tell an agent to run:

1. **Check the tool's source of truth, in this order, and use the first that answers.**
   1. The installed CLI: `<tool> --help`, `<tool> <subcommand> --help`, `<tool> --version`.
   2. The tool's own shipped docs or skill guides, read from a checkout at the version in use
      (README, `docs/`, `skill-guides/`).
   3. A current docs source: the product's MCP server (Vercel, Neon, Supabase, Microsoft Learn,
      Sentry, …) or a web/docs search. Prefer the newest page; today's date matters.
   Memory of how a tool "usually" works comes last, never first.
2. **Match the user's shell and location.** The user is on Windows PowerShell with `C:\` paths.
   Check quoting, a bare `<` (reserved), `&&` (needs PowerShell 7), heredocs, `$env:` syntax and
   path separators. Say which directory to run from.
3. **Say who runs it.** A command that only makes sense inside an agent session (for example
   Orca's `worker-start --worktree new-child`, which nests under the coordinator's workspace)
   must not be handed to a human at a bare prompt.
4. **No bare placeholders in a runnable line.** Put a real value, or list the values to replace
   separately. Never leave `<x>` in a line meant to be pasted.
5. **Say what you checked and what you did not.** "Checked against `--help` (v…)", "from the docs
   at <path or URL>", or "untested: tool not installed here". Never present an unchecked command
   as working.
6. **If you cannot verify, say so** and give the check to run first (`<tool> --help`).
