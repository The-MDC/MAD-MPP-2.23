---
name: codex-review
description: Use when the user asks for a second-agent or Codex review, or before merging a change to money, auth or maths code. Claude does the work, the Codex CLI reviews it, Claude checks each finding.
---

# Codex review

One agent writes, a different one reviews.

1. Run `codex login status`. If it is not signed in, ask the user to run `codex login` themself, and stop.
2. Commit the work, then run `codex review --base origin/main` (or `codex review --uncommitted`).
   `--base` cannot be combined with instructions. To review against acceptance criteria, pass them alone:
   `codex review "Review this branch against origin/main. It passes only if: ..."`
3. Check every finding against the code before acting. Fix the real ones; say which you rejected and why.
4. One round. Review again only after fixing something serious.

A review sends the diff to OpenAI and uses the user's OpenAI plan. Never include secrets or `.env` files.
