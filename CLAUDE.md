# MAD-MPP-2.23 — standing instructions

## Read this first

**`docs/MAD_GAMBIT_MASTER.md` is the single source of truth.** Outstanding work is **PART 0**,
at the top; everything after it is reference. Read PART 0 before planning anything.

**Do not create a second planning document.** MASTER's own header says so, and the rule was
earned: ~150 scattered planning docs were consolidated into it, with 114 files and ~36.5k
lines deleted in the same commit. New durable facts, TODOs and decisions get **folded into
MASTER** in the right Part — never filed beside it as a dated `HANDOFF_*.md` or `PLAN_*.md`.

The only sanctioned generated file is `docs/THREAD_CLOSEOUT.md` — a single, fixed-path,
always-overwritten session handoff. See "Closing a thread" below.

`AGENTS.md` is the in-app **MADHAT'r persona** for LLM features. It is not agent operating
instructions and does not govern how you work in this repo.

## Closing a thread

**When the user says "close this thread"** — or "close out this thread", "wrap this up",
"session handoff", "hand off", "I'm done for today", or otherwise signals the session is
ending — do this:

1. **Invoke the `close-thread` skill** (`.claude/skills/close-thread/SKILL.md`). It carries
   the full procedure and template.
2. **If that skill does not load for any reason, do it manually anyway** — this instruction
   is the fail-safe, and the requirement does not depend on the skill being found:
   - Fold every **durable** item from the session into `MAD_GAMBIT_MASTER.md` **first**
     (corrections where the wrong fact lived, new work into PART 0 §5, founder-only items
     into §3/§4, new environment constraints into §6, future-session traps into §7, a dated
     line in PART I).
   - Then write **`docs/THREAD_CLOSEOUT.md`**, overwriting it, containing: a paste-able
     new-chat opener · what shipped · outstanding items grouped by *who can act* · **everything
     that failed, timed out, or could not be verified** · suggested extras · and a "do not
     redo" list.
   - Verify every count and path against the tree before writing it. Mark anything
     unverifiable as ‹verify› and say why.
   - **Commit and push.** The container is ephemeral — an uncommitted close-out is lost.

Never let the close-out become the record while MASTER goes stale. MASTER first, always.

## Working constraints that will bite you

- **`npm ci` / `npm install` fail — the npm registry is 403 from the agent container.** There
  is still no `npm install`, but the local type-check, lint, gates and tests do run through a temporary junction to a checkout
  that has `node_modules` (MASTER PART 0 §7); CI is the verification of record. **Never
  hand-edit `package-lock.json`** — every CI job runs `npm ci`.
- **The database is Supabase** (project MADGambit-MMP). A cloud agent container may not reach TCP 5432 or 6543.
- **Cross-org `add_repo` is refused** — this session is scoped to owner `maddegen`.
- **A green gate is not evidence until you confirm it is looking at something.** Three
  separate gates in this repo have silently scanned nothing: `contracts/script/**` outside
  `foundry.yml`'s filter, `master-maths/` matched by no workflow at all, and Placeholder
  Guard's pathspecs (`contracts/src/**/*.sol` matched **0** files — git pathspecs are not
  shell globs; `*` already crosses `/` and `**` matches a literal path component). Check the
  **file count** a filter yields, not just its exit code.

## Terminal commands you hand the user — verify first (founder, 2026-12-04)

**Never give a terminal command from memory.** Before any command the user will run (or that you
tell an agent to run), check it against the installed CLI (`<tool> --help`, `--version`), the
tool's own shipped docs or skill guides, or a current docs source (the product's MCP server, or a
web/docs search) — in that order — and say what you checked. Match the user's shell: they are on
**Windows PowerShell**. No bare `<placeholder>` in a runnable line; say who runs it and from which
directory. If you could not verify it, say "untested" and give the `--help` check first. Rule:
`.claude/rules/common-cli-verification.md`; procedure: `.claude/skills/verify-cli-commands/SKILL.md`.
The incident that earned it: an unverified `orca orchestration worker-start … <slug>` failed twice
in PowerShell, and was an agent-only form handed to a human.

## Pull requests — always attach the link (founder, 2026-12-05)

**Whenever you mention a pull request — in chat, in a PR comment, in MASTER, in a close-out — give
its full URL, not just `#N`.** Form: `https://github.com/The-MDC/MAD-MPP-2.23/pull/<number>`
(for another repo, that repo's `/pull/<number>`). This applies every time, including when the
number is only being referred back to, and including lists of merged PRs.

## Repo shape

**One repo (founder decision, 2026-11-09).** `The-MDC/MAD-MPP-2.23` is the only code repo: all work
lands on its `main`, and it feeds Vercel preview and production and Supabase. The private
`MADGambit-Official-MMP` was retired on 2026-11-09 after its remaining work was folded in here. If a
session opens in an old clone of it, do not build, open PRs or deploy from it. This repo is private (founder, 2026-11-18), so
the Vercel Hobby plan cannot deploy it until the team is on Pro. Check material before any change that would make it public.

- `verify/` — the Next.js 16 app, and **Vercel's configured root directory**
- `contracts/` — Solidity + Foundry, Arbitrum One
- `master-maths/` — the Jetpack Compose Android client. **Dormant, not abandoned**: it is a
  second client of the same product, and the web maths is a port of *its* `GambitMath.kt`.
  Keep it nested — both trees define `app/`, and hoisting it back collides on `app/page.tsx`.
- `docs/MAD_GAMBIT_MASTER.md` — the only planning document
- `docs/maths/MAD_GAMBIT_MATHS_ENGINE.html` — the single source of truth for the maths: the Engine Room, twenty sections (founder, 2026-11-18). MASTER Parts VI and VII are pointers to it. **Do not create a second maths document.** The code (`verify/lib/gambit-game-math.ts` and neighbours) is still the authority where the two disagree

## Data pattern — settled, do not reopen

**ADR-008: `pg` Pool + Next.js Route Handlers.** `@neondatabase/serverless` and Server Actions
were explicitly evaluated and rejected. Marked *"Settled. Do not reopen without a new ADR
superseding this one."*

**Hosting: Vercel + Supabase** (database moved off Neon 2026-12-07). MASTER Part VIII is the migration
audit, retained as a **contingency with named reopen triggers** — not a pending proposal.
