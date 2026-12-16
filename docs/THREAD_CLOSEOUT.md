# Thread close-out — 2026-12-15 (design systems, Supabase-cutover prep, concierge refresh)

**Source of truth is `docs/MAD_GAMBIT_MASTER.md`.** This file is transient: what happened this session, what is broken, and what to do next. It is overwritten every close-out. Durable items from this thread were folded into MASTER first (PART 0 §3 two new rows and one corrected; §5 CF12 and CF13; §6 three constraints; §7 one trap; PART I). The previous close-out (2026-11-19, the maths thread) is in git history at `dfab90c`; its durable content is already in MASTER.

Branch `claude/thread-handoff-179733778923391`, cut from `main` @ `fa95696` · PR https://github.com/The-MDC/MAD-MPP-2.23/pull/295 (draft) · repo visibility **private** (founder, 2026-11-18).

**How to use this file.** Section 3 is the work, grouped by who can act: **A** is the founder's (decisions and console clicks no agent can make), **B** is an agent's (each item is a small PR from `main`, with a "done when"), **C** is what is blocked on access from an agent container. Hand B items to an agent one at a time. Do not give an agent an A item.

## 1 · Start the next chat with this

> Repo `The-MDC/MAD-MPP-2.23` (private); work from `main` (`fa95696` on 2026-12-15: every check run green, including `Unit tests (vitest)`; the only red is the Vercel "Account is blocked." status, which comes from stale projects in another Vercel team and is not code). Read `docs/MAD_GAMBIT_MASTER.md` PART 0 first, then `docs/THREAD_CLOSEOUT.md`. Production is on Supabase since 2026-12-07; the only Neon step left is the founder deleting the project in the console. This thread's four PRs are all merged. The one agent job ready to go is **CF13** (re-audit `verify/content/madhatr/knowledge.md` against code that moved since 2026-12-07, and refresh its dated news); start from the list in section 3 B1. Do **not** redo the Supabase cutover, the concierge audit, the design-system builds, or the feeds research; do **not** add feeds to `FEED_SOURCES`, delete a design-system artifact, or quote a price or a sale amount without the founder's yes. Use `gh api` only (the GitHub MCP is retired). Never hand the founder a terminal command from memory: verify it first, and they are on Windows PowerShell (`CLAUDE.md`). Every PR you mention gets its full URL.

## 2 · Shipped this thread (2026-12-04 to 2026-12-07)

| PR | Merged (UTC) | What it actually changed |
|---|---|---|
| https://github.com/The-MDC/MAD-MPP-2.23/pull/253 | 2026-12-05 20:26 | The verify-first rule for terminal commands and the always-attach-PR-links rule (`CLAUDE.md`, `.claude/rules/common-cli-verification.md`, `.claude/skills/verify-cli-commands/SKILL.md`, instincts); `git.deploymentEnabled: false` in the root `vercel.json` so two stray Vercel projects stop Git-building. |
| https://github.com/The-MDC/MAD-MPP-2.23/pull/254 | 2026-12-07 02:44 | `verify/.env.example` rewritten for Supabase (transaction pooler on 6543, `DATABASE_CA_CERT`, `DB_POOL_MAX`); the live Supabase state recorded in MASTER; the stale Neon skill text corrected. |
| https://github.com/The-MDC/MAD-MPP-2.23/pull/256 | 2026-12-07 09:36 | `.github/workflows/plugins.yml` runs the `plugins/` tests (17, canned scanner output). That cleared the dark-code gate that had turned `main` red since https://github.com/The-MDC/MAD-MPP-2.23/pull/250. Also found and recorded: `node --test <dir>` fails on Node 22+, so the workflow uses a quoted glob. |
| https://github.com/The-MDC/MAD-MPP-2.23/pull/255 | 2026-12-07 09:42 | `knowledge.md`: 36 audited findings applied (perps buy-only, VIP seat bought as a Golden Ticket, Shield premium a 2–4% dial, voting designed not live, 11 contracts, and more); prediction-market landscape, US regulation (split in two) and a crypto digest rewritten from sources dated 5 Dec; a guard test (`verify/lib/madhatr-knowledge-refresh.test.ts`); the stale `rss-feeds.ts` header; MASTER CF12. |

**Outside the repo (Claude Artifacts, all private):** four design systems built and checked: MAD Gambit https://claude.ai/artifact/3hCcWxsMyyHUZ6pteyXHtS, MAD Degens https://claude.ai/artifact/MDjMxKowUkBNzbjpHgCa19, Neon Noir https://claude.ai/artifact/6MJbn1tzdjzzHYzgwe4mcg (53 colour tokens, 6 themes) and Gilded https://claude.ai/artifact/UrfqDBPgnLXpPo9Y6aLtVa (55 tokens, 3 themes). On 2026-12-07 I confirmed that both resolve every `{token}` reference in every theme and that the contrast figures recompute.

**Landed on `main` without this thread since 2026-12-07 (so nobody redoes or contradicts it):**

| PR | What |
|---|---|
| https://github.com/The-MDC/MAD-MPP-2.23/pull/262 | **Production moved to Supabase** (MADGambit-MMP). MASTER: Neon variables are removed from Vercel and GitHub. |
| https://github.com/The-MDC/MAD-MPP-2.23/pull/267 | Market creation fixed (every market gets a resolution spec; trading stops at the close; a daily sweep refunds an unresolved market). **No winner can be declared yet.** |
| https://github.com/The-MDC/MAD-MPP-2.23/pull/294 | Market engine to spec S1–S28 (a library, wired to nothing; `fill()` refuses until the founder picks the open constants); the 60% Shield rung removed; soft volatility amplifier; ω recalibrated. |
| https://github.com/The-MDC/MAD-MPP-2.23/pull/293 | USDC escrow per market and one signed order path (contracts and a TypeScript order interface). |
| https://github.com/The-MDC/MAD-MPP-2.23/pull/277 | The concierge stops reciting engine coefficients (symbolic forms in `knowledge.md`). |
| https://github.com/The-MDC/MAD-MPP-2.23/pull/264 and https://github.com/The-MDC/MAD-MPP-2.23/pull/292 | Concierge reply banks and learning from votes; an embeddable concierge for getmadg.com. |

## 3 · Outstanding — ordered by who can act

### A · Blocked on the founder (no agent can do these)

**A1 · Delete the Neon project `long-block-56563188`.** *Where:* https://console.neon.tech/app/projects/long-block-56563188 (sign in as yourself). *Do:* check its branches and the recovery window first (MASTER PART 0 §4, the "Supabase — done 2026-12-07" row). That row records that a last comparison found no real data written to Neon after the copy, and that the Neon-only rows are your own 5–6 December test traffic, left behind on purpose. *Why an agent can't:* the Neon connector sees only the free "Nick" organization and a search for this id returns nothing (checked 2026-12-15). *Done when:* the project is gone from the console; then strike the Neon half of S0 item 2 and the "Left, founder only" sentence in that row.

**A2 · Preview and Development hold production database and service-role credentials.** MASTER (same row) says the Supabase integration syncs its variables to Production, Preview and Development, so every PR preview build runs with production credentials. *Decide:* split Preview/Development onto a separate database (a Supabase branch or a second project), or record that you accept it. *Done when:* Preview and Development point at a non-production database, or MASTER says "accepted" with a date.

**A3 · Remove the stale Vercel projects in team `madgambit`.** They post the red `Vercel – mad-mpp-2-23: Account is blocked.` status on `main` and every PR. MASTER (PART 0 §4, the free-tier platform row) lists them: a second `mad-mpp-2-23`, `mad-mpp-2-23-kyxg`, `mad-mpp-2.23` (host `mad-mpp-223`) and `madgambit-frontend`. Still present on `main` @ `fa95696` (checked 2026-12-15). ‹verify› that you can sign in to that team; if the account itself is blocked this may need Vercel support. *Done when:* a new PR shows no `Account is blocked.` status.

**A4 · Design systems: nine Claude Artifacts against your target of at most four.**
- **Mine, keep:** MAD Gambit, MAD Degens, Neon Noir, Gilded (links in section 2).
- **Two untouched empty copies:** https://claude.ai/artifact/NCEbuR6ZK6srA4J2tP6od2 and https://claude.ai/artifact/NTxtWaytaV4p9xqbmPp2pQ. Say "delete" for each, one at a time; an agent will not delete an artifact on a general instruction.
- **Three made 9–10 Dec outside this thread** from `Nocturne.zip` and `Modernist.zip`: Nocturne https://claude.ai/artifact/F7m2tKAi757d6feBoXgDgk, Modernist https://claude.ai/artifact/UXH1H6yZoCarY1pcFMAj6E, Nocturne Modernist https://claude.ai/artifact/NVHfny4Fdqse1nYn4k7M9s ("dark ground, light hints"). *Decide:* do they replace Neon Noir and Gilded, or sit beside them? Either way the count is above four until something goes.
- **Still open from the build:** Egg White (`#FFFAFA` in the 2024 guidelines, `#F9FEFF` on the swatch); the Degens logo vectors, type and scale.
- *Done when:* the count is at most four, or you name a different target.

**A5 · Rulings that gate agent work** (each is already a row in MASTER PART 0 §3 or in Workstream S; this thread did not change them, and I confirmed the terms appear there but not each row's current wording, so read the row, not this summary):
1. **Who funds a creator-made market's payout** (corrected row; creation itself works). Also whether the 7-day result window and the family defaults stand.
2. **The $MADx sale amount** (224.6M or 270M). The concierge states the labelled 224.6M only as the deployed contract's limit with "nothing minted", and never 270M.
3. **CR8TR's 60% rung** in the engine versus canon; **Golden Ticket**: is a bought ticket the seat or must it convert, the price and sale, and the 28.8% versus 28% floor.
4. **Market engine S1–S28 open constants and the S9 and S11 defects** (from https://github.com/The-MDC/MAD-MPP-2.23/pull/294).
5. **Staking (ENG4):** whether the app keeps showing the ladder as an APY. The concierge still quotes the APYs, so it must follow your answer.
6. **Whether a creator's own trades earn a share**; **the NVIDIA trial key in production**; **Nova versus One**; the Shield band and tier cap (M4); how the protocol remainder splits.
7. **Which "Lit"?** lit.trade (a trading terminal on Hyperliquid, not a prediction market) or Lighter (ticker LIT; 15-minute BTC/ETH binary options since 2026-10-19). The concierge leaves it out until you say.

**A6 · Carried from the 2026-11-19 close-out, status ‹verify› (this thread did not touch them; they are the S0 list in MASTER Workstream S):** Vercel Pro (the repo is private on a Hobby team), the admin sign-in env script, `REGISTRAR_TOKEN`, deleting `MADGambit-Official-MMP`, the ~2 GB `ollama pull qwen2.5:3b` approval, the Zoho mail move and BIMI/DKIM/DMARC, `mdc-raw` housekeeping. Open MASTER and strike what is already done.

### B · Agent-doable (small PRs from `main`; the founder merges)

**B1 · CF13: re-audit the concierge file and refresh its dated news.** *Where:* `verify/content/madhatr/knowledge.md`; the tests `verify/lib/madhatr-knowledge.test.ts`, `madhatr-knowledge-prompt.test.ts`, `madhatr-keywords.test.ts` and `madhatr-knowledge-refresh.test.ts`. *Method (it produced 36 findings on 2026-12-07):* read every Say and Facts line against `verify/lib`, `docs/maths/MAD_GAMBIT_MATHS_ENGINE.html` and MASTER; code wins. *Re-check first:* every line that says "not live", "buy-only", "no sell path", "design rates" or "the owner's say-so" (the "Not built yet" bullet in "What is live, what is a demo, what is planned" says markets settle by the owner's say-so, and https://github.com/The-MDC/MAD-MPP-2.23/pull/267 changed how a new market ends); the perps and sell-path lines against https://github.com/The-MDC/MAD-MPP-2.23/pull/269; the engine lines against https://github.com/The-MDC/MAD-MPP-2.23/pull/294; USDC plays against https://github.com/The-MDC/MAD-MPP-2.23/pull/293. **Hold** the staking APY lines until A5.5 is answered. *Refresh the dated news* ("as of 5 December 2026"; each outcome is unchecked): the 7 Dec Senate vote on the CFTC nominees, CME basketball futures on 15 Dec, the 16 Dec Maryland rehearing deadline and Webull's Ohio halt, the GENIUS Act taking effect 18 Jan 2027, the CLARITY Act lapsing 3 Jan 2027, and Kalshi's Nevada Supreme Court window (90 days from 4 Nov, about 2 Feb 2027). Source every claim from a primary page and keep the "(source, date)" form; quote no prices. *Rules that bite:* a new topic's keywords must not include `fee`, `news`, `headlines` or `valuation`; each topic stays under 12,000 characters (the guard test enforces both). *Done when:* CI is green, every changed line cites its source in the PR, and the file's "As of" header is updated.

**B2 · CF12: the feeds, after the founder decides.** *Decide first:* a separate concierge feed list, or extend the satirical news hub (which needs new categories, because `FeedSource.category` has no prediction or regulatory value). `FEED_SOURCES` in `verify/lib/rss-feeds.ts` (26 entries) feeds the satirical hub, the satire engine and the scraper agent, not the concierge chat, so adding CFTC probes or hack headlines there is a product decision. The existing Reuters entry (`id: "reuters"`) returned 404 on 2026-12-05 and is still in the list. The 16 feeds that tested valid are in MASTER CF12 with their URLs; they were tested through Firecrawl only. *Done when:* the list is updated and each feed is fetched once from a deployed route, not from an agent container.

**B3 · Swap Netlify for the Vercel MCP in `.mcp.json`** (needs the founder's yes). `.mcp.json` lists `supabase, github, alchemy, figma, gmail, google-drive, netlify`; hosting is Vercel and the file is unchanged since 2026-11-02. Take the Vercel MCP address from Vercel's current MCP documentation, not from memory. `alchemy` is described as "AA-SDK" but the Privy/Alchemy AA plan never shipped (MASTER Part II §9): confirm before keeping it.

**B4 · Raise `text-dim` in Neon Noir and Gilded.** Computed 2026-12-07: Neon `text-dim` 2.58 to 3.08:1 and Gilded `text-dim` 1.79 to 3.07:1 on the ground ramp, both below 4.5:1. Gilded `text-muted` is 3.76:1 on `ground-4` and `red-500` is below 4.5:1 on `ground-3` and `ground-4`. Raise the values or mark the tokens decorative-only in the README. Also look at the two covers and the translucent themes, which were not checked. Do this after A4, so it is not done on an artifact that gets deleted.

**B5 · Carried from the 2026-11-19 close-out, status ‹verify›.** (a) The legacy maths docs (`MATH_AND_FORMULAS_REFERENCE.md`, `03-MATH-ENGINE-APPENDIX.md`) were deleted without a line-by-line diff against the Engine Room; MASTER does not record that one was done. Recover them from git history and fold anything missing into `docs/maths/MAD_GAMBIT_MATHS_ENGINE.html` (§8 cards and packs, §10 and §11 tournaments and EigenTrust were summaries without their formulas). (b) Artifacts last updated before the 2026-11-19 rulings: Three-Minute Room https://claude.ai/artifact/L2D3HRsYZNi3NVmirtMk8N (2026-08-19), Build Ledger https://claude.ai/artifact/PrXefX3RLzTuMRBNz2v4sf (2026-09-10) and The Paseome https://claude.ai/artifact/7G1At1uYSEQTB9AaDjDwqz (2026-10-23). Reading one returns its whole HTML inline: use a subagent and read to a file. The Conviction Deck (https://claude.ai/artifact/LTmCEhgqtER1LTfVHCQTAd) was updated 2026-11-20, after the rulings, so it is probably done.

### C · Blocked on environment or access (an agent cannot, from here)

- **Neon** (see A1): the connector cannot see the Vercel-managed project.
- **Live Vercel environment variables and the live site.** The Vercel connector returned 403 and 404 on project, deployment and environment calls earlier in this thread and was not retried on 2026-12-15. So **the live Production, Preview and Development variable audit was never verified**; only the repo side (`verify/.env.example`, MASTER) was audited. The founder, or an agent with a working Vercel token, must read the dashboard.
- **vitest and `npm ci`** cannot run in an agent container; CI is the verification of record (MASTER PART 0 §6, §7).
- **Anything that needs the founder signed in:** Neon console, Vercel team `madgambit`, Artifact deletion.

## 4 · Failed, timed out, or unverifiable this thread

- **The usage limit (HTTP 429, a 5-hour window that resets at 01:00 UTC) stopped all three Sonnet agents before 2026-12-07** (Neon Noir and Gilded, the concierge audit, the concierge research). They were resumed on 2026-12-07 after the reset and their saved work was kept. The first design-agent runs had also been stopped by you earlier and had published empty scaffolds for Neon Noir and Gilded; those were completed on 2026-12-07.
- **A compound `git push --force-with-lease` was denied** by the auto-mode classifier. I did not retry it: I cut a fresh `claude/<topic>-<timestamp>` branch and pushed normally. A merged PR takes no later pushes either.
- **Direct `curl` to the feed hosts was refused by the agent proxy.** The 16 feeds were validated by fetching raw XML through Firecrawl on 2026-12-05, never from a Vercel runtime. The Reuters feed returned 404. Four candidates failed (Prediction News, Elliptic, L2BEAT, Limitless).
- **The GitHub MCP is retired for this organization:** `gh api` REST only; GraphQL and `gh pr` are refused. Recorded in MASTER PART 0 §6.
- **vitest could not run locally.** On 2026-12-07 I ran the knowledge tests through a small shim (31 passed, and a planted stale claim made the guard tests fail). CI later confirmed: `Unit tests (vitest)` is green on `main` @ `fa95696`.
- **`node --test plugins/oss-security/scripts/` fails** on Node 22 with "Cannot find module"; the test file's own header recommended it. Fixed in https://github.com/The-MDC/MAD-MPP-2.23/pull/256.
- **A stop hook asked me to commit untracked files on 2026-12-15.** They were two stale `__pycache__/*.pyc` caches from the 5 Dec card-art test run, in a directory (`tools/card-art/`) that no longer holds anything on `main` since the generator moved into the app (https://github.com/The-MDC/MAD-MPP-2.23/pull/265). I deleted them rather than commit bytecode.
- **A raw Artifact read returns the whole page inline.** Use `path` or `paths` so the files are saved locally.
- **Not verified, and why:** the outcomes of every dated news item in the concierge file (no source read after 5 Dec); whether Polymarket's $21B round closed; the Federal Register date of the CFTC's final event-contract rule; the live site and live environment variables (C above); the covers and translucent themes of Neon Noir and Gilded; that the Supabase cutover is healthy today (MASTER records `/api/v1/health/db` ok on 2026-12-07; I did not call it); the date of the founder's 60% Shield decision (now recorded in MASTER as founder, 2026-12-15, in https://github.com/The-MDC/MAD-MPP-2.23/pull/294).
- **Local checks of this PR:** `node scripts/check-gates.mjs` from `verify/` printed "gate check" with no problem, 36 path patterns across 13 workflows, 10 uncovered groups all enumerated (155 files), and 135 test files with 0 orphans. Run on Linux with Node 22; not run in PowerShell. Nothing else ran: this PR changes only `docs/`.

## 5 · Suggested — not asked for, worth doing

- **A weekly concierge freshness pass as a scheduled task:** the dated news ages weekly and nothing in the repo notices.
- **One Supabase branch per PR for Preview** (the equivalent of the retired Neon branch-per-PR), so previews stop holding production credentials (A2).
- **A CI check that `knowledge.md`'s "As of" date is under 30 days old:** the same drift (this file said 2026-10-27 in December) would then fail loudly.
- **Run the `oss-security` plugin once now that its tests run in CI** (https://github.com/The-MDC/MAD-MPP-2.23/pull/256), and read what it reports as not scanned.

## 6 · Do not redo

- **The Supabase cutover** (https://github.com/The-MDC/MAD-MPP-2.23/pull/262): production is on MADGambit-MMP. Do not run the Neon copy again; the Neon-only rows are test traffic left on purpose.
- **The concierge audit** (36 findings, applied in https://github.com/The-MDC/MAD-MPP-2.23/pull/255) and **the competitor, regulation and crypto research as of 5 Dec.** Refresh the dated items (B1); do not start from scratch.
- **The four design-system builds** (structurally verified 2026-12-07). Do not rebuild them; do not create a fifth.
- **`plugins.yml`, the verify-first rule, the PR-link rule and the `deploymentEnabled: false` guard** (https://github.com/The-MDC/MAD-MPP-2.23/pull/253, https://github.com/The-MDC/MAD-MPP-2.23/pull/256).
- **Settled:** ADR-008 (`pg` Pool and Route Handlers); Vercel plus Supabase; the 1.88% rake; creator share 28.8%, 40% at 25K+ followers, 60% for a VIP seat or Triple 8 Golden Ticket (revised 2026-12-15); the Shield is a 28.8% to 40% scale and the 60% rung is gone; supply shown as 888.8M total and 224.6M sale, labelled, nothing minted; the concierge never quotes a price, a sale amount beyond that, or a 60% Shield.
- **Never** delete an artifact, add a feed to `FEED_SOURCES`, or reopen `Account is blocked.` as a code bug without the founder's say. **Never** create a second planning document: durable items go into MASTER.

## Appendix — verified facts used above

- **`main` @ `fa95696` (2026-12-15):** check runs success: Analyze (actions), Analyze (javascript-typescript), Analyze (python), Playwright (pages load, no uncaught errors), Postgres (migrations, schema, SQL tests), Supabase Preview, Unit tests (vitest), Verify, deploy, guard; skipped: the Analyze matrix placeholder. Commit statuses: `Vercel – mad-mpp-2-23` failure "Account is blocked."; `Vercel Deployments – Too Expensive` success; `Vercel Deployments – MAD-MPP` pending. No open PRs before this one.
- **Merge times (UTC):** https://github.com/The-MDC/MAD-MPP-2.23/pull/253 2026-12-05 20:26; https://github.com/The-MDC/MAD-MPP-2.23/pull/254 2026-12-07 02:44; https://github.com/The-MDC/MAD-MPP-2.23/pull/256 2026-12-07 09:36; https://github.com/The-MDC/MAD-MPP-2.23/pull/255 2026-12-07 09:42; https://github.com/The-MDC/MAD-MPP-2.23/pull/267 2026-12-08 01:29; https://github.com/The-MDC/MAD-MPP-2.23/pull/294 2026-12-15 07:13.
- **Design-system artifacts:** nine of type "Design System" in the account listing on 2026-12-15. Token files: Neon Noir 53 tokens in 6 themes; Gilded 55 tokens in 3 themes; six hex values identical across their primary themes.
- **Neon connector:** one organization, "Nick" (free plan); a search for `long-block-56563188` returned no projects.
- **`verify/lib/rss-feeds.ts`:** 26 entries; the Reuters entry (`id: "reuters"`) is still present. **`.mcp.json`:** seven servers, last changed 2026-11-02 in https://github.com/The-MDC/MAD-MPP-2.23/pull/189.
- **Root `vercel.json`:** `git.deploymentEnabled` is `false`. **Contracts:** `contracts/src` holds 11 `.sol` files, 2,057 lines (counted 2026-12-07).
