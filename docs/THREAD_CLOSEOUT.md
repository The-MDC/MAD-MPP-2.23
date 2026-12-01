# Thread close-out — 2026-11-20, revised 2026-11-30 and 2026-12-01 (handoff to the next Claude Code session)

**Source of truth is `docs/MAD_GAMBIT_MASTER.md`.** This file is transient: what happened this session, what is broken, and what to do next. It is overwritten every close-out and is the one handoff file; do not create a second. Durable items from this session were folded into MASTER first: one PART 0 §3 decision row (card art), a "Card art — what is left" paragraph in Workstream E, one PART 0 §7 trap, and a PART I line. The 2026-11-19 close-out (the maths thread) is carried forward below, not kept. **Revised 2026-11-30:** work continues purely in Claude Code, so the instructions aimed at Hermes were removed from this file. Nothing was deleted: the Hermes profiles and builds on the founder's laptop, and the MADHAT'r concierge material (`.agents/skills/mad-gambit-concierge`, the in-app concierge, `AGENTS.md`), all stay. The MADHAT'r concierge stays a Hermes build (founder, 2026-11-30). **Revised 2026-12-01:** a bug hunt, card art CA1 to CA4 and the GAFFE-O-MATIC pinball game landed on three branches (§2a); MASTER gained Workstreams P, H and U, three §3 rows, three §7 traps and a PART I line.

Repo `The-MDC/MAD-MPP-2.23` (private) · branch `claude/hermes-handoff` cut from `main` @ `dfab90c` (#240, 2026-11-20 05:02 UTC) · no PR opened for this branch · no other PR open on the repo when this was written · CI on `dfab90c`: Verify, Unit tests (vitest), Postgres, guard and deploy all green (the Vercel statuses are not code, see §4).

## 0 · How to use this file (next Claude Code session)

1. Read `docs/MAD_GAMBIT_MASTER.md` PART 0 (§1 to §7), then this file, then the skills in §7 for the item you pick up.
2. MASTER wins over this file. If they disagree, fix the one that is wrong and say so in the PR.
3. Claude Code loads `.claude/skills/*` by itself. The `.agents/skills/*` files, including the MADHAT'r concierge skill (`mad-gambit-concierge`), are plain Markdown: read the one an item needs before starting it. Every command here uses `gh api` or plain git.
4. Rules that apply to every step (MASTER Workstream S): a step is done when `tsc`, `type-check:tests`, lint, `vitest` and `check-gates` pass **and** a named test fails without the change. The founder merges; agents are refused. No canonical constant changes without the founder.

## 1 · Start the next chat with this

> Repo `The-MDC/MAD-MPP-2.23` (private). Three branches wait for the founder to review and merge (none has a PR yet): `claude/hunt-fixes`, `claude/card-art-ca1-ca4`, `claude/pinball-gaffe-o-matic` (MASTER Workstreams H, E and P). Work from `main` (@ `dfab90c` on 2026-11-20), never from the old `MADGambit MMP` folder on the founder's laptop (its `origin` is the retired `MADGambit-Official-MMP`, and it carries uncommitted work). Read `docs/MAD_GAMBIT_MASTER.md` PART 0, then `docs/THREAD_CLOSEOUT.md`. Your queue, in order: (1) **the card art generator**: CA1, CA2 and CA4 are done on `claude/card-art-ca1-ca4`; CA3 (the step that feeds `verify/public/cards/`) remains; do NOT run it or download any model weights without the founder's word; (2) **the maths gaps** in §3.3 B: recover the four deleted legacy maths docs from git history and diff them against the Engine Room, write out the card, pack, auction, wear and prize formulas (Engine Room §8, §10, §11), then the parity fixtures (S2); (3) **the 3.0 sprint plan** S1 to S19 in MASTER Workstream S, one step at a time. Do not apply M1, M2, M4, M5, M6 or M7 (founder decisions), do not change any canonical constant, do not mint, do not touch Vercel, Supabase or DNS settings, and do not recreate the deleted maths docs. Vercel checks fail on every PR because the repo is private on a Hobby plan, not because of code; judge by Verify, Unit tests, Postgres and guard.

## 2 · Shipped since the last close-out (checked against the commit log of `main`)

| Where | What |
|---|---|
| **#238** (merged 2026-11-19 06:51 UTC) | One maths file. The four legacy maths docs are gone from the tree (`MATH_AND_FORMULAS_REFERENCE.md`, `03-MATH-ENGINE-APPENDIX.md`, `CANONICAL_NUMBERS_2026-08-19.md`, and the maths skill's `canonical-numbers.md`); about 30 references repointed; MASTER Parts VI and VII are pointers; the 2026-11-19 close-out and MASTER folds. `ENGINE_URL` in `verify/lib/node-registry.ts` (line 70) now reads `https://www.madgambit.io/presentations/decks/engine-room`. The old `madgambit.io/maths-engine-room.html` returned 404 on 2026-11-19; `madgambit.io/presentations/decks/engine-room` returned 200 (followed redirects, no sign-in). |
| **#239** | Pitch decks: four-tier staking ladder; the VIP seat bought as a Golden Ticket. |
| **#240** | Founder rulings 2026-11-19: fee split settled, four tiers, 1.88% rake, Five Faces and Zeitgeist active, stale references fixed. |
| **#237** (merged 2026-11-19 00:06 UTC; earlier in the thread) | The Engine Room, 20 sections, and eight tested libraries (`verify/lib`: `path-independent-cost`, `conviction-scaling`, `volatility-bound`, `shield-book`, `inventory-bound`, `spread-machinery`, `market-diagnostics`, `no-trade-reasons`), 8 test files, 100 tests in those eight files. **None is imported by app code** (they import only each other). No canonical constant changed. |

This session (2026-11-20) shipped no code, only this handoff.

## 2a · Pushed 2026-12-01 (branches, not merged; no PRs opened)

| Branch | Commit | What | Checked |
|---|---|---|---|
| `claude/hunt-fixes` (PR #242) | `1b04d9a` | Six fixes from a read-only bug hunt of `main`: welcome-grant race, transfer recipient validation and lock order, one rounding rule in `fill()`, strict `outcomeIndex` in swap, HMAC-keyed pack nonce, bounded rate-limiter memory. MASTER Workstream H. | Dispatched CI (Verify) and Unit Tests: green; 99 test files passed; the new `ledger-and-book-guards.test.ts` (7) and `pack-nonce.test.ts` (10) ran. |
| `claude/card-art-ca1-ca4` (PR #243) | `e797322` | Card art CA1, CA2, CA4: requirements, README, ignored output, ten stdlib tests, `.github/workflows/card-art.yml` (fails unless ≥10 tests ran). | Card Art Tests green on push (10 tests). Removing the archetype refusal made 3 tests fail (checked locally). |
| `claude/pinball-gaffe-o-matic` (PR #244) | `6457ea7` | GAFFE-O-MATIC, the MADHAT'r roast pinball: engine, four tables, roasts, server replay, `0030_pinball.sql`, two routes, `/pinball`, GamBits rules (off), Calibration Arena scoring. MASTER Workstream P. | Dispatched CI (route guard, tsc, test type-check, lint, `next build`), Unit Tests (102 files; the four pinball files ran 52 tests) and Database (`0030_pinball.sql` applied to an empty Postgres; re-running was a no-op): all green on the first run. Not played in a browser (§4). |


| `claude/gambits-economy` → PR #245 (stacked on #244) | `2e8eff9` | The founder's GamBits spec: the 10-billion reserve vault, wallets, earning, swap, purchases, bug bounty, P2P market, the 24 to 48 hour upgrade timelock. MASTER Workstream G$. | Unit Tests, CI, Database (18 real-Postgres tests), Foundry (111 tests) and the guards green; Vercel fails by design (Hobby, private repo). The Database run caught a real NULL bug in the bounty opt-in, fixed in `bbd3154`. |

## 3 · Outstanding, ordered by who can act

### 3.1 Blocked on the founder (no agent can do these)

0. **New 2026-12-01 (MASTER PART 0 §3):** review and merge PRs #242 to #244 and the economy PR in order (#244 first; the economy is stacked on it); the **GamBits decisions still open** (the GamBits / "gambits" rename, heat levels and an age gate, voice, who approves the daily headline, a payment provider, the $MADx price and the daily budget); a **per-wallet limit for `/api/v1/madx/buy`**. Answered 2026-12-01: reserve, rate, purchase limits and penalty, 1.88% everywhere, no Ontario review. After merging, apply `0030` and `0031` with the other migrations, set `GAMBITS_VAULT_KEY` and `GAMBITS_PAYMENT_WEBHOOK_SECRET`, open `/admin/gambits` as master, set the $MADx price and the daily budget, then switch earning on.

1. **Card art: offline tool or in-app job?** (new, MASTER PART 0 §3). The founder said the generator "must be coded into the codebase". It is in as a tool. Options: (a) finish it as a tool (CA1 to CA4; no billing, no runtime risk; recommended first); (b) add an admin-only job that calls a hosted FLUX endpoint (about $0.01 an image on the prototype README's own estimate ‹verify›) and returns an image plus sidecar for review, never auto-minting (CA5); (c) both, (a) then (b). (b) spends money and Vercel cannot run FLUX, so it needs the founder's word.
2. **Vercel Pro.** The repo is private, team `MAD-MPP` is on Hobby: every PR shows failing Vercel checks and nothing deploys from Git. Upgrade at `vercel.com/mad-mpp?upgradeToPro=github-private-org-to-hobby`, or reopen the repo (not before a full-history secret scan and a review of `docs/boardy/`, `PROJECTS/investors/` and PART 0).
3. **Six maths decisions** (MASTER PART 0 §3, "Maths decisions waiting"; the 2026-11-19 close-out said five but listed six): M1 α from net open interest (changes prices); M2 normalise the conviction exponents to degree 1, or keep 4.70 and cap; M4 lift the 2%-4% Shield band or keep it; M5 funded staking share or the fixed ladder; M6 what a leg roll carries and what "b rising beyond a knee" means; M7 a scalar or binned maker for S. The libraries are built for each answer; nothing is applied.
4. **Fee distribution** (settled 2026-11-19: community 28.8% of platform net, to the community treasury). Still open: change `OPS_SHARE = 3500` in `contracts/madhat-core/src/prediction/BondingCurve.sol` to match, and decide how the protocol remainder divides between operations, the Shield pool and burn. The Furnace burn is a cap of up to 4.9% per 30 days.
5. **The S0 list** (MASTER Workstream S): admin sign-in env script; Supabase cutover inputs (`supabase login`, `DB_URL_POOLED`, `DB_URL_SESSION`, CA file); merge what agents open and say "deploy to production"; the one-line decisions (ledger kind for sell proceeds, VIP ladder order, Market+ framing); Vercel and GitHub housekeeping; delete the retired `MADGambit-Official-MMP` (still exists, private, last pushed 2026-11-17; needs `gh auth refresh -s delete_repo`); approve the roughly 2 GB `ollama pull qwen2.5:3b`; Zoho mail move and BIMI/DKIM/DMARC; `mdc-raw` housekeeping.
6. **Facts only the founder holds:** where the exec brief with the $360K-$500K early seed lives, the team and cap table, the registered location, the IP register count, the Novig and Lit peer rows.
7. **Deck rulings** given 2026-11-19 (conviction deck slide 08 and Appendix C on a copy; data room APYs re-derived; bond curve and quadratic voting reworded to DAO-phase; the 10% fee burn replaced by the 4.9% cap; TGE dates and BASE badges removed). ‹verify› that the site PR merged and the artifact was republished before treating these as done; not re-checked today.
8. **VIP seats and the Golden Ticket** open questions (PART 0 §3): ticket converts or is the seat; price and sale; whether CR8TR traction still qualifies; the wash-trade filter.
9. **The prototype repo** `MADdegen/MAD-Card-Art-Generator-67c18758-6f452a09` (private): keep or retire once CA1 is done. Not an agent's call.

### 3.2 Blocked on environment or access

- **A real card-art run** needs a GPU, a Hugging Face token and acceptance of the gated FLUX.1-dev licence ‹verify›; the weights are tens of gigabytes ‹verify›. The founder's laptop rule: no model or dataset download without asking first and stating the size.
- **Workflow files:** the Actions `GITHUB_TOKEN` is forbidden from writing `.github/workflows/` (MASTER §4), so CA4 needs a human push or a session with that permission. The same blocks the two `gh aw compile` lock files.
- **Supabase cutover (S4).** Migrations 0027, 0028, 0029 exist in the repo; per the 2026-11-19 close-out **0029 (`family_controls`) is applied nowhere** and production is still on Neon at roughly migration 0014 ‹verify, not re-checked today›.
- **Agent container limits:** npm registry 403, `*.neon.tech` and TCP 5432 blocked (MASTER §6).
- **Sources not re-read:** the Drive docs and Boardy's fixes document (§3.3 B item 4); Drive access exists only in Claude sessions with the Google connector.

### 3.3 Open engineering work

#### A. Card art generator into the codebase (new; the founder's instruction, 2026-11-20)

**What is there now (verified 2026-11-20):** `tools/card-art/generate_card.py` (4,990 bytes) and `tools/card-art/faction_prompts.json` (2,928 bytes), added by #209 on 2026-11-10 and rebuilt from the prototype: the eight canonical on-chain faction ids (`FACTION_CANONICAL_IDS`, `verify/lib/gambit-game-math.ts` line 1464) instead of the prototype's list; archetypes only, enforced in code by `is_archetype_only`; a sidecar JSON per image (faction, rarity, prompt, model, seed, `depicts_real_person: false`); rarity frames in `RARITY_TABLE` order (`gambit-game-math.ts` line 637). FLUX.1-dev plus the Canopus Pixar 3D LoRA. `torch` and `diffusers` are imported lazily inside `generate()`, so the prompt logic imports with the standard library alone.

**What is not there:** `requirements.txt`, a README, a `.gitignore` for `output/` (the script writes to `output/` relative to the working directory, so a run would leave PNGs to be committed by accident), any test, any workflow for it (the two Node workflows I read, `ci.yml` and `unit-tests.yml`, run inside `verify/`; none of the twelve workflow files is a Python job by name; the other ten were not opened ‹verify›), and any link to the app: nothing in `verify/` imports it, and the output never reaches `verify/public/cards/`. The app has 25 of 152 card images committed (`CARD_ART_COUNT = 25` in `verify/lib/card-art.ts`, tiled over the 992-serial deck).

**The prototype** (`MADdegen/MAD-Card-Art-Generator-67c18758-6f452a09`: private, 5 files, last pushed 2026-03-22, default branch literally named `The-MDC`) has the files that were not carried: `requirements.txt` (119 bytes, contents not read), the README and `output/.gitignore`. Its `generate_card.py` (4,071 bytes) uses a different faction list (Hollywood, Political, Tech, Sports, Music, Influencer, WallStreet, Royal) and its README pipeline begins "Scandal Scraper detects event → Celebrity/figure identified". **Do not port that step**: archetypes only is canon and is enforced in the script.

| Step | Work | Done when |
|---|---|---|
| **CA1** reproducible ✅ 2026-12-01 | `tools/card-art/requirements.txt` with pinned versions (start from the prototype's, ‹verify› its contents), a short `README.md` (run, outputs, the archetype rule, "needs a GPU, do not run in CI"), `tools/card-art/output/.gitignore`. | A clean virtual environment installs from the file; `git status` stays clean after a dry run of the prompt builder. |
| **CA2** tests ✅ 2026-12-01 (stdlib `unittest`, not pytest) | `pytest` for `is_archetype_only` and `build_prompt`: a role prompt passes ("a founder in a hoodie"); two capitalised words are refused (note this also refuses "Wall Street", by design: a false refusal costs one rewrite); "looks like" and "in the likeness of" are refused; unknown faction or rarity exits. Plus consistency tests that the keys of `faction_prompts.json` equal the ids in `FACTION_CANONICAL_IDS` and `RARITY_FRAME` equals `RARITY_TABLE` order (parse the TypeScript or keep a small JSON snapshot). A control that must fail: remove the refusal and the name test fails. | Tests pass with no GPU and no model download. |
| **CA3** feed the app | A script that takes approved PNGs, writes the next free `verify/public/cards/NNN.png` (never 001-025), updates `manifest.json`, runs `node verify/scripts/gen-card-art.mjs` (which regenerates `CARD_ART_COUNT`; do not hand-edit it), and reports the new count and the missing serial ranges. Decide where sidecar JSONs live (not under `public/`). | `CARD_ART_COUNT` matches the PNG count; `vitest` and `check-gates` pass. |
| **CA4** CI ✅ 2026-12-01 (the token used has `workflow` scope, so no human push was needed) | A Python job (or a step in `unit-tests.yml`) that runs the CA2 tests. Check the **file count** the path filter matches, not just the exit code: MASTER warns that three gates here once scanned nothing. Needs a human push (§3.2). | A deliberately broken test turns the job red. |
| **CA5** in-app trigger | Only after §3.1 item 1 is answered. If (b): an admin-only route (hosted FLUX endpoint, token in env, never in code), rate-limited, returns PNG plus sidecar for review, never mints. Upstream is the existing `verify/app/api/v1/agents/scraper/route.ts` and the `MarketProposal` shape (`suggested_card_name`); no real names anywhere in that chain. | Founder-approved spend; the 20-item checklist (S18) applied to the diff. |
| **Mint** | Out of scope until the supply and mint questions are settled (nothing is minted; `$MADx` `totalSupply()` read 0 on 2026-11-01). Contracts exist: `contracts/madhat-core/src/tokens/MadhatCard.sol`, `contracts/src/MADCard721.sol`, `contracts/src/MADCard1155.sol`; which is canonical is ‹verify› (MASTER Part II §8). | n/a |

**Guardrails from `.agents/skills/nft-card-pipeline/SKILL.md`:** prefer the original Drive art (`Product & DEV / _MΛĐHATs Gambit DEV / NFTCards*`, 152 finished cards) over regeneration unless the founder asks for new generations; never overwrite committed art without approval; never redistribute raw art or generator weights; always report the current `CARD_ART_COUNT` and missing serial ranges. That skill points at `references/card-art-workflow.md`, `references/rarity-treatment.md`, `assets/` and `scripts/`; **none of those exists in the tree** (only `SKILL.md`). Either write them or remove the pointers. The licences of FLUX.1-dev and the LoRA for commercial NFT use are ‹verify›.

#### B. The maths that is not finished

1. **Diff the four deleted legacy docs against the Engine Room.** They were deleted by #238 without a line-by-line diff. Recover from history: `git log --diff-filter=D --format=%h -1 -- <path>` then `git show <sha>^:<path>`, for `docs/archive/2026-06-android-lineage/MATH_AND_FORMULAS_REFERENCE.md`, `docs/boardy/execution-package/03-MATH-ENGINE-APPENDIX.md`, `docs/boardy/CANONICAL_NUMBERS_2026-08-19.md` and `.agents/skills/mad-gambit-math/references/canonical-numbers.md`. Fold what is missing into `docs/maths/MAD_GAMBIT_MATHS_ENGINE.html`.
2. **Write out the card, pack, auction, wear and prize formulas.** Engine Room §8, §10 and §11 name them but do not write them (verified: the page gives only Elo-style K = 32, `min(sqrt(stake), 240)` and the quadratic-funding match). The maths is in code, in `verify/lib/gambit-game-math.ts` (line numbers as of 2026-11-19; search for the names): `TOURNAMENT_PRIZES_BPS` 113, `EVOLUTION_BURN_COSTS` 128, `getAuctionPrice` 478, `RARITY_WEAR_PCT` 666, `calculateUsageWear` 677, `applyUsageWear` 684, `streakReward` 698, `PRIZE_BANDS` 798, `prizeForRank` 805, `calculateVictoryProbability` 822, `calculateTournamentScores` 866, `getFibonacciReward` 1304, `SCANDAL_PACK_TIERS` 1528 (floor $8.88 to cap $296.00), `scandalPackPrice` 1544. Callers: `/api/v1/packs/price`, `/api/v1/cards/wear`, `/api/v1/tournament/match`, `components/tournament-arena.tsx`. I confirmed the functions exist and who calls them; I did not read their bodies or check them against intent. **The Engine Room is published byte-identical to `The-MDC/MAD-Gambit-Site` `presentations/decks/engine-room.html`**: update both (two repos, two PRs). The page uses a template layer (`{{ }}` and `sc-camel-on-*` attributes); edit around it, and large contents-API payloads need a retry (§4).
3. **Not in the 20 sections:** the revenue-model method (`verify/lib/revenue-model.ts`, `revenue-engine.ts`), `payout-vector.ts` and `over-under.ts`.
4. **Sources never re-read:** Drive docs "MAD Gambit: Sovereign Protocol Maths" (`1OA4Kx3ya3NC06aLrznFlAXqnUCHe-w_QGNcPD7CHbsk`), "Master maths and algorithms", the four "MAD-Gambit-Maths Engine-Room" docs (`1SkM6bj0M78ajwa4oUQ8xho-K2CTmfXKa-QSlGI-rk_0`, `17cRwP0EnFKQVR9Rh7_eezBzAViqfjy0er9W5WxcOYvk`, `1K-qQhB_idYEYtieDDpOXm4LCggiBBYg8qhoxVCd953I`, `1EE-77_Sl2Hhhd3WrPQeFBkbrzkai2ThGC5RkdvA1SVg`), the two `MATH_AND_FORMULAS_REFERENCE` docs, Gmail "DevScope, consolidated" (threads `1a1cacc1e8e0bbc7`, `1a1cacf06fac53b5`) and Boardy's "remediating the scan findings" fixes document (settlement and security).
5. **M0 parity (S2).** Nothing compares the Kotlin and Python engines with the TypeScript. Verified hard clamps: `master-maths/app/src/main/java/com/example/engine/LiarMeterEngine.kt` line 18 (`min(0.65, max(0.08, volatility))`); `master-maths/app/fastapi_microservice/core/engine.py` lines 20 and 34 (same bounds); the volatility index is clamped to 10-90 in `EvolutionEngine.kt` line 20 and `GambitViewModel.kt` line 395. `master-maths/` holds 153 files on `main` (the 2026-11-19 close-out said 116; counted from the tree today) and no workflow builds it.
6. **Built as estimators only, run on no real data:** `market-diagnostics.ts` has `kyleLambda`, `hillEstimator`, `hillStability`, `varianceFinite`, `tailDependence`, `hawkesBranchingFromCounts` (a moment estimate) and `simulateHawkes`. **Not built:** a fitted Hawkes estimator with a confidence interval; the list of risk controls that rest on a variance (Hill follow-up); an exposure gate in tail-dependence terms (`exposure-gate.ts` caps gross notional per subject); data showing belief and record diverge (Boardy 1.1). **Not proven:** the Bregman family and the regret equivalence (Boardy 2.2, 2.3), listed "to establish" in the Engine Room.

#### C. The 3.0 sprint plan (MASTER Workstream S)

States below are copied from the 2026-11-19 close-out. Before starting a row, re-check it against the tree. Checked today: `lmsr-sell.ts`, `exposure-gate.ts`, `spread-market.ts`, `payout-vector.ts`, `over-under.ts` and `0029_family_controls.sql` all exist. **Hard holds:** no funding rate before Sim A and Sim B pass; VERSUS opens nothing until Sim E and the cointegration refusal both fire; the exposure gate is live before any spread market opens; no token claim in any deck until the supply question is closed (ruled 2026-11-17: 888.8M total, 224.6M sale, nothing minted; show both, labelled).

| Step | State | What is left |
|---|---|---|
| **S0** founder unblock | Open (§3.1). | The founder. |
| **S1** truth pass | Mostly done in #234. | Record #207-#240 in PART I; strike stale T1 text. |
| **S2** parity fixtures and `master-maths` CI | Not started. | Golden values from `gambit-game-math.ts`; Gradle compile job and pytest for the FastAPI service; strict-xfail oracle for the soft clamp. |
| **S3** validation harness | Not started as a harness. | Sims A, B, E and the combination layer as failing stubs; "same net position, any order, same price" against the live book. |
| **S4** Supabase cutover | Blocked on S0 item 2. | Dry-run `neon-to-supabase.mjs`, then `--apply`; `vercel-db-env.mjs`; preview first. |
| **S5** exit path | `lmsr-sell.ts` built (#227), no importer; the live exit pays nothing. | Wire behind `SELL_PATH_ENABLED`; the ledger-kind decision; retire the locked-price redemption when it ships. |
| **S6** ledger gaps | Not started. | `POST /api/v1/bets` through `fill()` or retire it; T1 2c; CF1 treasury account. |
| **S7** wire the exposure gate | Library only; one importer, `spread-market.ts`. | Positions table keyed by subject; `FOR UPDATE` on the subject row inside `fill()` and the sell path. |
| **S8** wire resolution | Library (0027), no route, no cron. | A route and a daily sweep; void returns stakes. |
| **S9** measurement and proofs | Estimators built (§3.3 B item 6). | Fitted Hawkes with an interval; the proofs; the variance-control list; the tail-dependence gate; divergence data. |
| **S10** the spread family opens (M7) | Machinery built; `canOpen` refuses every market. | Scalar or binned maker on S; wire behind S7; Sim E; EG lag choice on real tapes. |
| **S11** seasons and progression | Not started. | After S10; write the concrete loops first. |
| **S12** agents and copy-trade | Not started. | Same gate, exposure check and ticket guard in one transaction. |
| **S13** the UGC open market | Not started. | Schema first; no feed, no uploads, no subjective question. |
| **S14** UX/UI | Not started. | `next/font`, `next/dynamic`, accessibility, mobile at 390px. |
| **S15** carried backlog | Scheduled. | See MASTER S15. |
| **S16** repeat audit | After S5-S12. | Same nine perspectives, same measurements. |
| **S17** containers | `verify/Dockerfile` and compose exist, written not run. | Per-family image target; gateway. |
| **S18** the 20-item security checklist | Applied per diff; no standalone pass. | The 20 items in MASTER S18 (rate-limit and CSRF rows especially). |
| **S19** market-type coverage as modules | Foundation code built, wired into nothing. | Manifest registry; versioned APIs and OpenAPI; per-family kill switch that freezes entries and never exits; the chaos test; apply 0029. |
| **M0-M7** | See MASTER "State of the maths items, 2026-11-19". | The six decisions (§3.1 item 3), then wire in dependency order, M0 first. |

Older workstreams (TD, D, E, C, CF, G) are in PART 0 §5 and were not touched by this thread, except E (card art, above).

#### D. Stale material

- Claude artifacts still stale: Conviction Deck `LTmCEhgqtER1LTfVHCQTAd`, MAD Gambit Deck `3hCcWxsMyyHUZ6pteyXHtS`, Three-Minute Room `L2D3HRsYZNi3NVmirtMk8N`, Build Ledger `PrXefX3RLzTuMRBNz2v4sf`, Paseome `7G1At1uYSEQTB9AaDjDwqz` (from the 2026-11-19 list; not re-checked). Reading one returns its whole HTML inline; use a subagent.
- `PROJECTS/platform/HANDOFF.md` and `SPRINT.md` said "6 tiers vs 4" and a "1.888% ghost fee"; `verify/content/madhatr/knowledge.md` contradicted itself on whether Five Faces and Zeitgeist trade today. #240 says "stale references fixed" ‹verify› whether these were among them.
- `docs/boardy/*` investor files still carry older asks and revenue figures as history.
- Stale branches: `claude/deck-consistency-1.88-seed` (MADGambit-Presentation-Engine); Dependabot branches on `MAD-MPP-2.23`.
- The `.agents/skills/nft-card-pipeline` skill's missing reference files (§3.3 A).

## 4 · Failed, timed out, or unverifiable this session

**2026-12-01:**
- **The QA Bug Hunter plugin could not run.** It was enabled on the account mid-session, but plugins load at session start, so `/…:hunt` returned "Unknown skill". The hunt was done by hand, read-only, on `origin/main` through `git show` (no checkout). A new session can run the plugin itself.
- **A temporary worktree was refused** by the auto-mode classifier (creating one in `C:\mdc\mpp` and linking its `node_modules`). Everything was committed through the GitHub git-data API instead and checked by dispatching CI on each branch. No local `tsc`, lint or vitest run happened; the pure logic was checked with Node's type stripping in the scratchpad.
- **The pinball game was not played in a browser.** No dev server could run without a checkout. Physics was checked by simulation (every table: games end when idle, no ball leaves the table, speed never exceeds the cap, server replay equals live play), not by a human. Tuning on a real phone is Workstream P item P-9.
- **The 2025-10-04 Dev Scope (4,682 lines) was not read line by line:** its own digest (file 01) was read in full, plus the spec's quests, P2P, lottery and always-time sections. The prompt guide in `03_attachments/` was not reopened. The package's personal driver record (PNG) was not opened and is not in the repo.
- **`MAD-GAMBIT-HANDOFF.md` (2026-08-07, the perp instrument deck)** was checked against `main`: `instrument-chrome.ts` exists; `octavian-mesh.tsx` was merged into `octavian-creature.tsx` (MASTER §7 already says so); the backend it implies (`/perps/:family/report`, `/reading`, `/octavian/state`) is not built and was not added (MASTER B-phase items cover the deck).

**2026-11-20:**

- **A wrong answer from this thread, corrected:** I told the founder the card art generator was "not in the codebase" and that nothing in `MAD-MPP-2.23` referenced it. It is in (`tools/card-art/`, #209). Cause: I searched code for the repo's name, but the folded-in files do not contain it, and then compared against an `origin/main` of the wrong repo. MASTER §7 now carries the trap. List the tree instead: `gh api "repos/The-MDC/MAD-MPP-2.23/git/trees/main?recursive=1" --jq '.tree[].path'`.
- **Local `origin` is the retired repo.** In the founder's `MADGambit MMP` folder, `origin` is `The-MDC/MADGambit-Official-MMP`; local `main` sat at `955f8f7` (#176) and was at least 89 commits behind the live `main` when compared on 2026-11-19. The working tree also holds uncommitted work (21 modified files including `docs/MAD_GAMBIT_MASTER.md`, and untracked `datahouse/`, `site/`, `tools/`, `verify/app/api/octavian/`, brand-symbol and NIM files). **Do not pull, reset or clean there.** This handoff was written through the GitHub API, not through that checkout.
- **GitHub code search** returned HTTP 403 (rate limit, 10 requests a minute) on 2026-11-19 at 15:50 UTC after six queries; the core limit was fine. Results from code search are also not exhaustive (it missed `tools/card-art`).
- **Not run at all:** `vitest`, `tsc`, lint, `check-gates`, `pytest`, any card generation. This session changed only Markdown. CI on `dfab90c` (not on this branch) is green: five checks, read from the check-runs API.
- **Vercel statuses** fail on every PR ("Cannot deploy from a private GitHub organization repository on the Hobby plan" and "Account is blocked"); #237 merged with them red. Not a code failure.
- **The live Engine Room page** was not viewed rendered; only `curl` status codes (200 for the new path, 404 for the old) were checked. The site deploy once reported success while `curl` could not see the new text (behind the presentations guest login or client-rendered).
- **Figures in a pasted interview answer** (196 of 200 creators; 81% chose the build) are **not in the repo** (code search for "196 of 200", "81%" and "copy-script" returned nothing). Unverified; not used anywhere in the docs.
- **Not read:** the prototype's `requirements.txt` and `faction_prompts.json`; the Drive docs and Boardy's fixes document; the bodies of the card, pack and prize functions.
- **Tooling quirks** (carried): `npm ci` and `npm install` fail with 403 in agent containers; local tests run through a temporary `node_modules` junction (MASTER §7), removed afterwards; `jq` is not installed in the founder's Git Bash; bash heredocs with apostrophes fail (use a file-writing tool); `mklink /J` fails from Git Bash (use PowerShell `New-Item -ItemType Junction`); the auto-mode classifier refused `git checkout -- .` and variable-glob deletes; contents-API and signed-commit payloads over roughly 250 KB can return HTTP 499 or 409: retry after `sleep 8` and do not split the file; large reads (raw artifact reads, Gmail threads, Drive search results) return tens of thousands of tokens inline.

## 5 · Suggested, not asked for

- ~~Do CA1 and CA2 first~~ done 2026-12-01, with CA4.
- Diff the deleted maths docs now (§3.3 B item 1): the cheapest way to answer "has all the maths been added".
- Add the S2 golden values and the `master-maths` CI job before wiring anything: two engines disagree today and nothing checks it.
- Write the missing `references/` files for the `nft-card-pipeline` skill, or remove its pointers.
- Run a full-history TruffleHog scan so the repo can be reopened quickly if Vercel Pro is not wanted.
- ‹verify› whether `CLAUDE.md` on `main` lists `tools/`, `site/` and `datahouse/` in "Repo shape"; the copy on the founder's laptop did not.

## 6 · Do not redo

- **The maths consolidation.** One file, 20 sections; MASTER Parts VI and VII are pointers; four legacy maths docs are deleted. Do not recreate `CANONICAL_NUMBERS`, `MASTER_MATHS_AND_ALGORITHMS.md`, a second Engine Room, or a Part II.7 mirror of the numbers.
- **The code review, the maths audit and the numerical validation** (36 checks).
- **The card art generator.** It already exists in `tools/card-art/` and is rebuilt on canon. Do not recreate it from the prototype, do not bring back the prototype's faction list, and do not add a "celebrity or figure identified" step.
- **A name search to decide whether a prototype is in the repo** (§4).
- **The deck corrections** on the live presentations (merged) and the Presentation-Engine conflicts.
- **Settled decisions:** supply 888.8M total / 224.6M sale, nothing minted, contract `0x6972370e1caAA3624F37D7e87C28e1089D00151f` (the `0xb61...` address is a different token); the 1.88% rake; creator 28.8% to 40% of gross on creator-made markets only; community 28.8% of platform net; the Shield is a 28.8% to 40% scale and the 60% whale rung is engine-only, not canon; four-tier staking ladder; the classifier has eight types; GARCH sigma is bounded softly; ADR-008 (`pg` Pool + Route Handlers); staying on Vercel + Neon (2026-08-18), with the database moving to Supabase (2026-11-02); the hard holds above.
- **Applying M1, M2, M4, M5, M6 or M7** without the founder's sign-off.
- **A PR that already merged does not take later pushes;** branch from `main` again.

## 7 · Skills the next session needs

Repo skills are Markdown files with frontmatter. Paths were checked against the tree on 2026-11-20.

| Work | Read first | Why |
|---|---|---|
| Card art (CA1-CA5) | `.agents/skills/nft-card-pipeline/SKILL.md`; `verify/docs/CARD_CANONICAL_REFERENCE.md`; `verify/lib/card-art.ts`; `tools/card-art/generate_card.py` | Serial tiling, rarity treatment, the proprietary gate, `gen-card-art.mjs`. Its `references/` files do not exist. |
| Card visuals and brand | `.agents/skills/brand-enforcer/SKILL.md`; `.agents/skills/dopamine-ui-design-system/SKILL.md` | Logos, emblems, consistent card treatment. |
| Maths | `.agents/skills/mad-gambit-math/SKILL.md` and its `references/math-verification-checklist.md`, `safe-math-language.md`; `.agents/skills/mad-shield-tokenomics/SKILL.md`; `docs/maths/MAD_GAMBIT_MATHS_ENGINE.html`; `verify/lib/gambit-game-math.ts` | Canonical numbers, safe wording, the Shield. Code wins over the page where they differ. |
| Contracts and minting | `.agents/skills/solidity-foundry-security/SKILL.md`; the `engineering:*` Solidity skills if available in the host | Anything touching `MadhatCard.sol`, `MADCard721/1155.sol`, `BondingCurve.sol`. Nothing is minted. |
| Scraper and corpus | `.agents/skills/scandal-corpus-graphrag/SKILL.md` | The upstream of card names; archetypes only downstream. |
| Gates and every PR | `.agents/skills/production-readiness-gate/SKILL.md`; MASTER Workstream S "Rules for every sprint" and S18 | Done means a named test fails without the change. |
| Concierge and AI features | `.agents/skills/mad-gambit-concierge/SKILL.md`; `.claude/skills/ai-sdk/SKILL.md`; `.claude/skills/vercel-ai-gateway-anthropic/SKILL.md` | The MADHAT'r persona is product behaviour, not operating instructions for you (`AGENTS.md`). |
| Database | `.claude/skills/neon-db`, `neon-vercel-integration`, `neon-branchable-backend` | Neon and Vercel patterns; the Supabase move is S4. |
| Pitch and decks | `.agents/skills/whitepaper-pr-gtm/SKILL.md` | Deck claims must match the ledger and the code. |
| Parallel work | `.agents/skills/multi-agent-swarm/SKILL.md` | If the work is split across sessions or subagents. |
| Closing a thread | `.claude/skills/close-thread/SKILL.md` | MASTER first, then this file, overwritten. |

Competencies the queue needs: TypeScript and `vitest` (invariant-first tests with a control that must fail); Python and `pytest`; Foundry; the GitHub contents API (and its large-payload retry); careful editing of a templated HTML page; Windows and Git Bash quirks (quote every Windows path).

**On the founder's laptop** these standing rules apply (they are also in the user-level `CLAUDE.md`): write only inside the repo the task belongs to; commit work on a branch and push it, never leave loose files or uncommitted changes; temporary files only in a scratchpad, deleted before the turn ends; commit and PR text inline, never saved as files; no `npm install` or `pip install` outside a repo; no backups, mirrors, bundles or second clones; no extra worktree without asking; no model, dataset or installer download without asking first and stating the size; say at the end exactly what was left on disk.

## Appendix · Verified facts used above (2026-11-20)

- `main` head `dfab90c` (#240); open PRs on the repo: none; #237 merged 2026-11-19T00:06:49Z; #238 merged 2026-11-19T06:51:39Z.
- `tools/` on `main` holds exactly two files: `card-art/faction_prompts.json`, `card-art/generate_card.py`; history: one commit, `a23f09a` (#209, 2026-11-10). The prototype's blob hashes differ from both.
- `verify/public/cards/` holds 25 numbered PNGs plus `manifest.json`; `verify/scripts/gen-card-art.mjs` exists; `CARD_ART_COUNT = 25`.
- `.agents/skills/` has 11 skills and `.claude/skills/` has 9, each with a `SKILL.md`.
- `main` tree: 2,322 files; none of the four deleted legacy maths docs is present.
- Engine Room (`docs/maths/MAD_GAMBIT_MATHS_ENGINE.html`): 20 numbered sections plus a "The raw maths." footer; mentions Paseome (2b), 12b, Bregman, Hawkes, Kyle, Hill and tail dependence.
- Last commit touching `gambit-game-math.ts` and `mpp-math.ts` before #238: `3fa1196` (#224, 2026-11-11). `master-maths/` untouched since before 2026-11-17.
