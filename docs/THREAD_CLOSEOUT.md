# Thread close-out — 2026-11-19 (the maths thread)

**Source of truth is `docs/MAD_GAMBIT_MASTER.md`.** This file is transient: what happened this session, what is broken, and what to do next. It is overwritten every close-out. Durable items from this session were folded into MASTER first (PART 0 §3, §4, §6, §7, a "State of the maths items" block in Workstream S, and PART I). **The maths now lives in one file: `docs/maths/MAD_GAMBIT_MATHS_ENGINE.html`.**

Branch `claude/maths-handoff` (cut from `claude/maths-single-source` @ `2b9ecb1`, which holds two commits `main` does not: the MASTER Parts VI/VII stub and the maths-conflict resolution) · this file's PR is the one that carries them to `main` · `main` @ `5cd3e63` (#237 merged 2026-11-19 00:06 UTC) · repo visibility **private** (founder, 2026-11-18).

## 1 · Start the next chat with this

> Repo `The-MDC/MAD-MPP-2.23` (private), work from `main`. Read `docs/MAD_GAMBIT_MASTER.md` PART 0 first, then `docs/THREAD_CLOSEOUT.md`. The maths has one home: `docs/maths/MAD_GAMBIT_MATHS_ENGINE.html` (the Engine Room, 20 sections; MASTER Parts VI/VII are pointers; the code in `verify/lib` still wins over it). Seven new maths items (M1–M7, Engine Room §14–§20) exist as eight tested libraries in `verify/lib`, **wired into nothing, no canonical constant changed**; five founder decisions gate them (MASTER Workstream S, "State of the maths items"). First: (1) check whether the handoff PR (`claude/maths-handoff`) is merged, and merge or re-open it; (2) the Vercel checks fail only because the repo is private on a Hobby plan, not because of code; (3) do **not** redo the maths consolidation, the deck corrections or the audit, and do not recreate `CANONICAL_NUMBERS`, `MASTER_MATHS_AND_ALGORITHMS.md` or any second maths document. Local tests run via a temporary `node_modules` junction (MASTER PART 0 §7); remove it afterwards.

## 2 · Shipped this session (2026-11-16 to 2026-11-19, the maths and presentations thread)

Everything below is merged unless marked.

| Where | What |
|---|---|
| **MAD-MPP-2.23 #234** (merged 2026-11-18) | Workstream S, the 3.0 sprint plan; container files; branch consolidation record. |
| **MAD-MPP-2.23 #237** (merged 2026-11-19) | `docs/maths/MAD_GAMBIT_MATHS_ENGINE.html`: the Engine Room, 20 sections (§1–§13 as built, §2b Paseome, §14–§20 new), corrected against the code and MASTER; eight libraries (`path-independent-cost`, `conviction-scaling`, `volatility-bound`, `shield-book`, `inventory-bound`, `spread-machinery`, `market-diagnostics`, `no-trade-reasons`) with 94 tests written invariant-first with a control that must fail; code review fixes (3 correctness findings) and 5 more from the Vercel bot's inline review comments; a 36-check independent numerical validation. |
| **Not yet merged (this PR)** | The two commits after #237: MASTER Parts VI and VII stubbed; `MATH_AND_FORMULAS_REFERENCE.md`, `03-MATH-ENGINE-APPENDIX.md`, the maths skill's `canonical-numbers.md` and `CANONICAL_NUMBERS_2026-08-19.md` deleted; ~30 references repointed (code comments, Boardy package, `.claude/settings.json`, concierge `knowledge.md`, `CLAUDE.md`, `node-registry.ts` `ENGINE_URL`); MASTER Part II.7 turned into a pointer. Plus this close-out and the MASTER folds. |
| **MAD-Gambit-Site #1** (merged) | The live `madgambit.io/presentations` pages: new Engine Room (278,086 bytes, byte-identical to the source), data room, conviction deck, IP sheet, home page and presentations index corrected (staking four tiers, eight market types, soft σ bound, 60% Shield rung not canon, fee waterfall net rule, supply 888.8M / 224.6M, funding $1.48M / $250–300K / $25–35K, modelled revenue range). |
| **MADGambit-Presentation-Engine #9, #8** (both merged) | #9 deleted the two Engine Room HTML copies; #8's modify/delete conflict was resolved (its edits to the retired copies dropped, the old 13-section PDF dropped, two collateral decks repointed). |
| **Artifacts** | Claude Docs "The 20 Sections of Maths" `claude.ai/artifact/YAryK7wajo9jMcrsun68RX` (rewritten to 20 sections); "MΛĐ Gambit IP Sheet" `claude.ai/artifact/5roVf9icSGjg7xju1AFj8r` (republished from the corrected deck). |

Earlier in the same thread (already in MASTER): market-type coverage audit (23 types), the 90-day research (R1–R9), S19 foundation code, the four-year revenue model, supply ruling (888.8M total / 224.6M sale), the approved discrepancy register applied.

## 3 · Outstanding — ordered by who can act

### Blocked on the founder (no agent can do these)

1. **Vercel Pro.** The repo is private and the team `MAD-MPP` is on Hobby, so every PR shows failing Vercel checks and nothing deploys from Git. Upgrade at `vercel.com/mad-mpp?upgradeToPro=github-private-org-to-hobby`, or reopen the repo. **Do not reopen without** a full-history secret scan and a review of `docs/boardy/`, `PROJECTS/investors/` and PART 0 (they hold investor and founder-only material).
2. **Five maths decisions** (each has a built, tested library waiting): M1 α from net open interest (changes prices); M2 normalise the conviction exponents to degree 1 or keep 4.70 and cap; M4 lift the 2%–4% Shield band or keep it; M5 funded staking share or the fixed ladder; M6 what a leg roll carries and what "b rising beyond a knee" means; M7 a scalar or binned maker for S.
3. **Fee distribution: settled 2026-11-19** (community 28.8% of platform net, paid to the community treasury). Still open: change `BondingCurve.sol` `OPS_SHARE = 3500` to match, and set how the protocol remainder divides between operations, the Shield pool and burn. The Furnace burn is a cap of up to 4.9% per 30 days, subject to market conditions.
4. **The S0 list** (PART 0 §5, Workstream S): admin sign-in env script; Supabase cutover inputs (`supabase login`, `DB_URL_POOLED`, `DB_URL_SESSION`, CA file); merge what agents open and say "deploy to production"; the one-line decisions (ledger kind for sell proceeds, VIP ladder order, Market+ framing…); Vercel/GitHub housekeeping (stale projects and environments, `VERCEL_TOKEN`, protect `main`); delete `MADGambit-Official-MMP` (still exists, private; needs `gh auth refresh -s delete_repo`); approve the ~2 GB `ollama pull qwen2.5:3b`; outside-repo items (Zoho mail move, BIMI/DKIM/DMARC); `mdc-raw` housekeeping.
5. **Facts only the founder holds** (register rows 3, 4, 7, 8, 11): where the circulating exec brief lives ($360K–$500K early seed), the team and cap table, the registered location, the IP register count (23 entries / 14 implemented / 2 verified against a 94% rating), the Novig/Lit peer rows.
6. **Deck rulings: given 2026-11-19, being applied in the site repo (see MASTER PART 0 rows).** Conviction deck slide 08 and Appendix C are to be corrected on a copy, not on the website deck. Data room: per-card APYs and the APY cap re-derived; the bond curve and quadratic voting claims reworded to ready-for-DAO-phase; the 10% fee burn replaced by the 4.9% cap; TGE dates and BASE badges removed. Verify the site PR merged and the deck artifact republished before treating these as done.
7. **VIP seats / Golden Ticket** open questions (PART 0 §3): ticket converts or is the seat; price and sale; whether CR8TR traction still qualifies; the wash-trade filter.

### Blocked on environment/access

- **Supabase cutover (S4).** Migrations 0027, 0028, 0029 exist only in the repo and on Supabase where applied; **0029 (`family_controls`) is applied nowhere**. Production is still on Neon, on the schema through ~0014. Do not deploy code that reads `book_exits`, `resolution_specs` or `family_events` while production is on Neon.
- **npm registry 403, `*.neon.tech`, TCP 5432** (unchanged; see §4 and PART 0 §6).
- **Drive docs and Boardy's "fixes document"** were not re-read this session (see "Maths not finished").

### Open engineering work — the 3.0 sprint plan (PART 0 §5, Workstream S) and the M items

Hard holds (unchanged): (1) the funding rate does not go live before Sim A (the drainer) and Sim B (the spike manufacturer) both pass; (2) VERSUS opens nothing until Sim E (the pair manipulator) and the cointegration refusal both fire; (3) the exposure gate is live before any spread market opens; (4) no token claim goes into any deck until the supply question is settled (it was ruled 2026-11-17: 888.8M total, 224.6M sale, nothing minted; keep both shown, labelled).

| Step | State (verified against the tree 2026-11-19) | What is left |
|---|---|---|
| **S0** founder unblock | 11 items open (above). | You. |
| **S1** truth pass | Mostly done in #234. | Record #207–#227 and #228–#237 in PART I; strike stale T1 text (see MASTER S1). |
| **S2** parity fixtures + `master-maths` CI job | **Not started.** `master-maths/` (116 files) is built by no workflow and still hard-clamps σ. | Golden values from `gambit-game-math.ts`; Gradle compile job and pytest for the FastAPI service; strict-xfail oracle for the soft clamp. |
| **S3** validation harness | **Not started** as a harness; the new libraries carry their own invariant tests. | Sims A, B, E and the combination layer as failing stubs; "same net position, any order, same price" against the live book. |
| **S4** Supabase cutover | Blocked on S0 item 2. | Dry-run `neon-to-supabase.mjs`, then `--apply`; `vercel-db-env.mjs`; preview first. |
| **S5** exit path (the sell path wired) | Library built (#227, `lmsr-sell.ts`), **no importer**; the live exit still pays nothing. | Wire it behind `SELL_PATH_ENABLED`; the ledger kind decision; retire the locked-price redemption when it ships. |
| **S6** ledger gaps | Not started. | `POST /api/v1/bets` through `fill()` or retire it; T1 2c; CF1 treasury account. |
| **S7** wire the exposure gate | Library only (`exposure-gate.ts`, its one importer is `spread-market.ts`). | Positions table keyed by subject; `FOR UPDATE` on the subject row inside `fill()` and the sell path. |
| **S8** wire resolution | Library built (0027), **no route, no cron**; `fill()` does not close trading at `closes_at`. | A route and a daily sweep; void returns stakes. |
| **S9** measurement and proofs | Estimators built (Kyle λ, Hill, tail dependence, Fano-factor Hawkes, no-trade table), **run on no real data**. | Fitted Hawkes with an interval; Bregman and regret-equivalence proofs; the list of controls that rest on a variance; the gate in tail-dependence terms; belief-versus-record divergence data. |
| **S10** the spread family opens (= M7) | Machinery built; `canOpen` refuses every market. | Scalar or binned maker on S; wire behind S7; Sim E; EG lag choice and both regression directions on real tapes. |
| **S11** seasons and progression | Not started; write the concrete loops first. | After S10. |
| **S12** agents and copy-trade | Not started. | Same gate, exposure check and ticket guard in the same transaction. |
| **S13** the UGC open market | Not started (schema only was ranked small and confident). | Schema first; no feed, no uploads, no subjective question. |
| **S14** UX/UI | Not started (baseline measured in MASTER). | `next/font`, `next/dynamic` splitting, accessibility and mobile (390px). |
| **S15** carried backlog | Scheduled, unchanged. | See MASTER S15. |
| **S16** repeat audit | After S5–S12. | Same nine perspectives, same measurements. |
| **S17** containers | `verify/Dockerfile` and compose exist, written not run locally. | Per-family image target and compose profile; gateway. |
| **S18** the 20-item security checklist | Applied to each diff this thread; no standalone pass. | The 20 items in MASTER S18; the rate-limit and CSRF rows especially. |
| **S19** market-type coverage as modules | Audit done; foundation code built (`lib/families/*`, `family-switch.ts`, `upstream.ts`, `payout-vector.ts`, `over-under.ts`, `db-config.ts`, `family-boundary.tsx`, `0029_family_controls.sql`), **wired into nothing**. | Wire the manifest registry; versioned APIs and OpenAPI; per-family kill switch freezing entries but never exits; the chaos test ("no part takes the platform down"); apply 0029. |
| **M0–M7** | See MASTER "State of the maths items, 2026-11-19" (table). Libraries built for M1–M7; nothing applied. | The five decisions above, then wire in dependency order (M0 first). |

Older workstreams (TD tech-debt register, D full-stack audit and madgambit.io, E the four prototype repos, C converge the two clients, CF carried items, G gate integrity) are unchanged in PART 0 §5; this thread touched none of them.

### Maths not finished (the answer to "have all the maths been added?")

- **Not proven:** the Bregman family and the regret equivalence (Boardy 2.2, 2.3). **Not built:** a fitted Hawkes estimator with a confidence interval; the Hill follow-up (which controls rest on a variance); an exposure gate stated in tail-dependence terms; the divergence data for perceived-versus-actual (1.1).
- **Probably missing, unchecked:** the deleted legacy docs were removed **without a line-by-line diff** against the Engine Room. §8 (cards, packs, Dutch auction, scandal-pack pricing, wear), §10 and §11 (tournament win probability, prize bands, EigenTrust) are summaries without their formulas. Recover from git history (`MATH_AND_FORMULAS_REFERENCE.md`, `03-MATH-ENGINE-APPENDIX.md`) and fold them into the Engine Room.
- **Not in the 20 sections:** the revenue-model method (it is in MASTER and `lib/revenue-model.ts`), the payout-vector and over/under libraries.
- **Sources not re-read this session:** Drive docs "MAD Gambit: Sovereign Protocol Maths" (`1OA4Kx3ya3NC06aLrznFlAXqnUCHe-w_QGNcPD7CHbsk`), "Master maths and algorithms", the three "MAD-Gambit-Maths Engine-Room" docs (`1SkM6bj0M78ajwa4oUQ8xho-K2CTmfXKa-QSlGI-rk_0`, `17cRwP0EnFKQVR9Rh7_eezBzAViqfjy0er9W5WxcOYvk`, `1K-qQhB_idYEYtieDDpOXm4LCggiBBYg8qhoxVCd953I`, `1EE-77_Sl2Hhhd3WrPQeFBkbrzkai2ThGC5RkdvA1SVg`), the two `MATH_AND_FORMULAS_REFERENCE` docs; Gmail "DevScope, consolidated" (threads `1a1cacc1e8e0bbc7`, `1a1cacf06fac53b5`) and Boardy's "remediating the scan findings" fixes document (the settlement and security side). The maths upgrade email (thread `1a1c8300f3deefe7`) and the founder's four-part brief were read.
- **The Kotlin and Python engines** (`master-maths/`) are untouched and unchecked against the TypeScript.

### Other artifacts and documents not updated

- Artifacts still stale: Conviction Deck `LTmCEhgqtER1LTfVHCQTAd`, MAD Gambit Deck `3hCcWxsMyyHUZ6pteyXHtS`, Three-Minute Room `L2D3HRsYZNi3NVmirtMk8N`, Build Ledger `PrXefX3RLzTuMRBNz2v4sf`, Paseome `7G1At1uYSEQTB9AaDjDwqz`. (Reading one returns its whole HTML inline; use a subagent.)
- `PROJECTS/platform/HANDOFF.md` and `SPRINT.md` still say "6 tiers vs 4" and mention a "1.888% ghost fee". `verify/content/madhatr/knowledge.md` contradicts itself on whether Five Faces and Zeitgeist are tradeable today (lines ~285, 503, 825) and still calls the GARCH bound "clamped" in a few places outside the three I fixed. `docs/boardy/*` investor files still carry the older asks and revenue figures (`$139.6M` etc.) as history.
- Stale branches still holding the old Engine Room copies: `claude/deck-consistency-1.88-seed` (MADGambit-Presentation-Engine). Dependabot branches on MAD-MPP-2.23 (#229–#233 merged earlier).

## 4 · Failed, timed out, or unverifiable this session

- **Vercel "Account is blocked" / "Hobby refuses private org repos"** on every PR check since the repo went private. Not a code failure. Whether CI (Verify, Unit tests, Postgres) went green on the **final** commits was not read: #237 merged with the Vercel checks red. ‹verify› `gh run list -R The-MDC/MAD-MPP-2.23` on `main`.
- **Local verification** was done through a temporary junction (see PART 0 §7): `tsc --noEmit` clean (TypeScript 7.0.2, matches the lockfile), ESLint clean on the new files, `check-gates` green (100 test files, 0 orphans), full vitest **98 files / 1,344 tests passed, 15 skipped** on 2026-11-18 before the last doc-only commits. It ran on the tree just before the maths-conflict commit; the later doc-only edits (the MASTER folds and this file) were not re-tested, and the Vercel preview and CI never ran for the two unmerged commits.
- **The live Engine Room page** (`madgambit.io/presentations/decks/engine-room`): the site deploy workflow reported success, but `curl` could not see the new text (the page is behind the presentations guest login or client-rendered). ‹verify› by loading it signed in. Print layouts and the Reference/§13 pages of the new Engine Room were not rendered; only the 03 Upgrade page was checked at mobile width in the preview pane, with no horizontal overflow.
- **Subagent work** (data room, conviction deck, IP sheet, site index, Presentation-Engine) was checked against the agents' reports and PR file lists, not re-read line by line.
- **`npm ci` / `npm install`**: registry 403 (unchanged). **`jq`** is not installed. **Bash heredocs with apostrophes** fail; use the Write tool for scripts. **`mklink /J` from Git Bash** fails; use PowerShell `New-Item -ItemType Junction`. The auto-mode classifier refused `git checkout -- .` and variable-glob deletes: use explicit paths.
- **HTTP 499 / 409 on large contents-API and signed-commit payloads** (data room 490 KB, Engine Room 278 KB): retry after `sleep 8`; do not split.
- **Large reads** (raw Artifact reads, Gmail `get_thread`, Drive search results, Claude Docs `read`) return tens of thousands of tokens inline and flooded the session several times.
- **Usage limit** was hit twice; work resumed from the summary. Two subagent tasks were handed work after it, and their scratch files were deleted.

## 5 · Suggested — not asked for, worth doing

- Diff the deleted legacy docs against the Engine Room now (git history), before anyone relies on the file as complete: it is the cheapest way to close "have all the maths been added?".
- Add the golden values and the `master-maths` CI job (S2) before wiring anything: two engines disagree today and nothing checks it.
- Wire the libraries behind flags one at a time in M-order, each with the decision it needs; none needs a database change except M5/M6 funding lines.
- Replace the three hand-edited "§N" citation styles in the decks with links to Engine Room §13 item numbers (done in the corrected decks; older docs still use the old numbering).
- Run a full-history TruffleHog scan now so the repo can be reopened quickly if Vercel Pro is not wanted.

## 6 · Do not redo

- **The maths consolidation.** One file, 20 sections, MASTER Parts VI/VII are pointers, four legacy maths docs deleted, references repointed. Do not recreate `CANONICAL_NUMBERS`, `MASTER_MATHS_AND_ALGORITHMS.md`, a second Engine Room, or a Part II.7 mirror of the numbers.
- **The code review, the maths audit and the numerical validation** (36 checks pass; revenue-model figures match; MacKinnon N = 2 constant critical values `−3.3377 − 5.967/T − 8.98/T²` at 5%, checked against QED Working Paper 1227).
- **The deck corrections** on the live presentations (merged) and the Presentation-Engine conflicts.
- **Settled decisions:** supply 888.8M total / 224.6M sale, nothing minted, contract `0x6972370e1caAA3624F37D7e87C28e1089D00151f` (the `0xb61…` address is a different token); the 1.88% rake; creator 28.8% of gross on creator-made markets only, 40% at 25K+ followers, 60% for a VIP seat or Triple 8 Golden Ticket (revised 2026-12-15); community 28.8% of platform **net**; the Shield is a 28.8% → 40% scale and the 60% whale rung is engine-only, not canon; four-tier eights staking ladder; the classifier has **eight** types; GARCH σ is bounded **softly**; ADR-008 (`pg` Pool + Route Handlers); staying on Vercel + Neon (2026-08-18); the funding rate, VERSUS and the exposure gate hard holds above.
- **Applying any of M1/M2/M4/M5** without the founder's sign-off: the guardrail is "do not change any canonical constant".
- **A PR that already merged does not take later pushes**; branch from `main` again.

## Appendix — verified facts used above

- PRs: MAD-MPP-2.23 #237 merged 2026-11-19T00:06:49Z; MAD-Gambit-Site #1 merged (main `2fea0e931`, deploy workflow green); MADGambit-Presentation-Engine #9 merged (`f8b2d50aa`) and #8 merged.
- New libraries (`verify/lib`): `path-independent-cost`, `conviction-scaling`, `volatility-bound`, `shield-book`, `inventory-bound`, `spread-machinery`, `market-diagnostics`, `no-trade-reasons`, each with a `.test.ts`.
- Measured: Engle–Granger size 5.05% (2,000 independent random-walk pairs, T = 250), power 100% (1,000 cointegrated pairs); Hawkes moment estimate reads 0.48 for a true 0.5, 0.79 for 0.8, 0 for Poisson; Shield sim: a flat 3% band pays out more than 3x its revenue, the book price keeps ~13% of revenue at a 15% margin and ~3% at an information edge of ±0.1, and loses ~5% at ±0.2; DL-LMSR worst case 1,030 $MADx at b = 1,200, V = $60K (break-even volume ~$55K); conviction degree 4.70 (×25.99 on doubling).
- Revenue model (base, gross fees, US$ M): Year 1 0.46, Year 2 2.32, Year 3 7.12, Year 4 16.46; Year 4 range 1.83–100.66; Year 4 volume ~$0.88B. A model, not a forecast.
