# MAD Gambit — Master Document

> **Single source of truth for the current Vercel + Neon + GitHub + Claude Code iteration.**
> Consolidated 2026-08-16 from ~150 scattered planning documents, which were deleted in the
> same commit. Git history retains every one of them if something here proves thin.
>
> **Outstanding work is PART 0, immediately below** — decisions, blockers and the build queue,
> ordered by who can act. Everything after it is reference.
>
> **This is the only planning document.** The deck lineage (Appendix A) was folded in on 2026-08-16,
> and the hosting audit (Part VIII) on 2026-08-18 — there is no second file to check. Do not create one.
> The one exception is the maths, by the founder's instruction of 2026-11-18: it lives in
> `docs/maths/MAD_GAMBIT_MATHS_ENGINE.html`, and Parts VI and VII below are pointers to it. A session handoff belongs
> *in here* too: 2026-08-18's went into PART 0 §7 and Workstream C, not into a dated file beside
> this one.
>
> **One sanctioned exception: `docs/THREAD_CLOSEOUT.md`.** A single, fixed-path, always-overwritten
> session handoff — never dated, never versioned, never kept in duplicate. It holds only what is
> *transient* (what broke this session, what to paste into the next chat); everything durable is
> folded in here first. Produced by the `close-thread` skill, with `CLAUDE.md` as the fail-safe
> if that skill does not fire. Unactioned items are **carried forward** into the new close-out,
> never preserved by keeping the old file.
>
> Outside its scope by design, and untouched: each subproject's own docs (`verify/docs/`,
> `contracts/madhat-core/`, `master-maths/`), live tooling config (`.claude/`, `.agents/`), and
> the decks themselves (`verify/public/pitch/*.html`).

---

## PART 0 — START HERE: OUTSTANDING WORK

*Everything currently open, ordered by who can act. The rest of this document is the reference
this part points back to. When an item here is done, delete it from here — don't let this grow
into a second changelog.*

## 1 · Where things stand

Merged and live on `main`:

| Area | State |
|---|---|
| **Docs** | ~150 planning docs consolidated into `MAD_GAMBIT_MASTER.md`. 114 files / ~36.5k lines removed, inbound links repaired. |
| **Maths** | One file: `docs/maths/MAD_GAMBIT_MATHS_ENGINE.html` (the Engine Room, twenty sections). Parts VI and VII here are pointers. Do not create a second maths doc. |
| **Octavian** | One creature across all mounts (`octavian-creature.tsx` + `lib/octavian-state.ts`): shared mood/orbit/zoom/selection, firefly star swarm, live platform-activity feed, reduced-motion. |
| **Agent brand** | ✅ *merged 2026-09-19 (#152).* One canonical name — **MAD-Gambit-Concierge** — for the single LLM character behind every user-facing surface. "The MADHAT'r" is its voice, not a second agent; Sentinel and Strategist are **modes**; Z-Liar and Decay are **product mechanics, not characters**; Tri-Agent is superseded and was never implemented. Full map in `.agents/skills/mad-gambit-concierge/SKILL.md` — do not restate it here. Code consolidated: `components/mad-gambit-concierge.tsx` + `MadGambitConcierge` export. Kept, because they name the *character* not the role: `lib/madhatr-persona.ts`, `brand/madhatr-logo.png`, `from: "madhatr"`. **URL paths unchanged** — restructuring the API surface is a product decision, not a brand one, and `npm ci` is 403 here so no build can verify it. |
| **CI** | Collapsed to fewer jobs by #108, which also path-filtered the guard and moved `actions/checkout` to **v4** (this row said v6). **Recovered 2026-08-24 after an eight-day outage — see immediately below for what merged unchecked in the meantime.** |
| **Repo** | Verified complete: working tree fully committed; `.gitignore` excludes only secrets, Vercel link artifacts and build products. |
| **Repo roles** | **One repo — founder decision, 2026-11-09**, replacing the two-repo split of 2026-11-03. `The-MDC/MAD-MPP-2.23` is the only code repo: all work lands on its `main`, and it feeds Vercel preview and production and Supabase. The private `MADGambit-Official-MMP` was retired on 2026-11-09 after its remaining work was folded in here (`site/`, `datahouse/`, `tools/card-art/`, Workstreams D and E in §5). |
| **Private-beta front door** | ✅ *merged 2026-10-28 (#169).* Anonymous visitors land on `/beta` (request access → `beta_signups`, `sql/0017`; "~ Creator Sign-in ~" → HMAC-signed HttpOnly `mg_beta` cookie, `lib/beta-gate.ts`). The MADHAT'r answers from **`verify/content/madhatr/knowledge.md` — edit that file, not code** (greeting echo, every 5th greeting a brush-off, a 16-rung pay-grade ladder for unknowns; `lib/madhatr-knowledge.ts`). Open-market floor: search/sort, cash-out (`sellQuote`), creator earnings, harm-policy validator. Bot/scanner guard and capture deterrents (PART II §6, layer 9). The same PR fixes `main`'s 155 type errors (stale `gambit-game-math.ts`). CI green: tsc 0, 450/450 tests, route guards, build. |

### The CI outage, 2026-08-16 → 2026-08-24 — resolved, but it left debris

**This supersedes the "verified green at merge" line that stood here.** For eight days every
workflow on every branch failed, then stopped completing at all:

| Workflow | Last success before | First failure |
|---|---|---|
| `ci.yml` | run 260 — 2026-08-16 **07:42** | run 261 — 2026-08-16 **08:07, on `main`** |
| `placeholder-guard.yml` | run 311 — 2026-08-16 **07:42** | run 312 — 2026-08-16 **08:07, on `main`** |

It reproduced on `main` across four branches, so it was never any one PR's change — and the
guard's own script passed when run by hand throughout. **The jobs never reached a runner:**
~3-second duration, `runner_id: 0`, `runner_name: ""`, logs 404, empty check output. From
2026-08-19 they stopped even reaching `failure` and simply sat in `queued`.

**Resolved 2026-08-24 ~16:18 UTC** — secret scan ran a genuine 21-second job and passed. The root
cause was never visible from inside an agent container (billing is not readable), so if it recurs,
*Settings → Billing → Actions* is still the first place to look.

**Two pieces of debris survive it, both live:**

1. **Three PRs merged completely ungated** — #105, #108, #131. #108 restructured CI itself and
   downgraded `actions/checkout` **v6 → v4**; #131 **re-enabled production deploys from `main`**,
   contradicting Part II.3. Neither was checked by anything. Re-run the gates on `main`.
   *The v4 downgrade has an observable cost:* the 2026-08-24 guard run warns
   *"actions/checkout@v4 targets Node.js 20… being forced to run on Node.js 24."* v6 did not.
   The change moved the repo onto a deprecation path, ungated — worth confirming it was intended.
2. **Orphaned `queued` runs** that will never complete: `ci.yml` #264/#265/#267/#268,
   `placeholder-guard.yml` #316/#318/#320/#321. **Stale artifacts, not live failures** — judge CI
   health only by runs created after 2026-08-24 16:18 UTC.

**And green ≠ done, now that it is back.** Lint, Slither and Dependency Review are **report-only** (Slither has ~135
untriaged findings — green means "ran"). Nothing blocks merge until branch protection requires
these checks on `main`. And the Octavian creature **merged without any human ever looking at it**.

---

## 2 · Do these first

### 2.1 — Visual pass on the Octavian creature 🟡 *rendered and reviewed 2026-08-26; human eyes still wanted*
It compiles, lints, type-checks, builds and passes tests. None of that catches a canvas that
renders wrong. Look at `/octavian`, the `/preview` inline mesh, and the desktop corner HUD.

**It has now been rendered.** The draw pipeline was reproduced in a headless-Chromium harness
importing the real `instrument-chrome` / `octavian-state` / `node-registry` (see §7 for the
recipe), which found and fixed a defect no source read had caught: node badges were drawn at
`7.5 * scale` — 20.5px on the 300px panel, **47.8px** in the 700px pop-out — with a depth
threshold of `p.k > 0.36` that sat barely above the *floor* of k's actual range `[0.339, 0.541]`,
so nearly every node was labelled at once. The creature was behind a wall of its own labels.
Font clamped to 6–10px, threshold raised to 0.47 (~the nearest quarter), selected node always
labelled. Measured envelope, worst painted pixel as a fraction of the half-box:

| case | envelope | |
|---|---|---|
| phone panel 300×300, calm | 73.3% | fits (82.2% before the label fix) |
| phone panel 300×300, agitated | 65.9% | fits |
| corner HUD 140×140 | 73.3% | fits |
| pop-out 700×700 | 73.3% | fits |
| zoom ×4 (max pinch-in) | 293.3% | clipped — expected, that *is* zooming in |

Identical figures at 140/300/700px confirm the `ORB_FIT` derivation is size-invariant as claimed.
**What a render still cannot answer:** whether the body reads well in motion, and whether the
mood-tier colour crossfade lands. That part still needs a person.

**A container-sizing bug was found and fixed since this item was written** (`0.42` → derived
`~0.262` of `min(w,h)`). `project()` places the sphere silhouette at exactly `R`, but nothing
budgeted for the outward bleed past it — spike `reach` alone reaches `~0.81R` beyond a node — so
the worst-case envelope was `~1.9R` against a half-box of `0.5`, i.e. **~152% of the container**,
and the spike arms were clipped at the canvas edge. Because bloom and reach scale with `r`, `r`
with `scale`, and `scale` with `R`, that ratio was **size-invariant**: it clipped identically in
the 280px corner HUD and on the full canvas, which is why it never presented as a small-screen
problem. `R` is now derived from `MAX_NODE_BLEED` so re-tuning the spike constants cannot silently
reintroduce it.

**What that fix does NOT settle:** whether the resulting body — visibly smaller — reads well, and
whether the three tuning constants are now right *as a set*. Still one-liners in
`components/octavian-creature.tsx`:
- `bloomR` — bloom scale.
- `reach` — diffraction-spike length. Watch for "noise" rather than "star".
- `swarm` (in the draw loop) — firefly drift amplitude. Should read alive, not jittery.
- `MAX_NODE_BLEED` — the envelope budget. Raise it and the body shrinks; lower it and spikes clip.

`prefers-reduced-motion` was traced through every motion pathway in the draw loop and **does** pin
the swarm — confirmed, not assumed. The one pathway left deliberately unpinned is the ambient
halo's opacity breathe (`haloPulse`): low-amplitude and non-spatial.

---

## 3 · Decisions only you can make

| Item | The tension |
|---|---|
| **`@neondatabase/serverless`** | You asked to install it + add a `neon()` helper. **ADR-008 (2026-08-05) explicitly evaluated and rejected exactly that**, mandates `pg` Pool + Route Handlers, and is marked *"Settled. Do not reopen without a new ADR superseding this one."* Options: (a) drop it, ADR stands — **my recommendation**; (b) write a superseding ADR; (c) use the ADR's own escape hatch — one edge-latency-sensitive route, its own ADR, never the default. |
| **Near-miss on real-money surfaces** | `dopamine-engine.tsx` renders some losses as almost-wins (`isNear = !won && roll < 0.58`, `components/dopamine-engine.tsx:34`). Verified 2026-08-27: it is on free-play `madCredits` behind a `Math.random()` PLACEHOLDER, so today it is the benign case. On real `$MADx` stakes it is the single most regulated pattern in this space. Recommendation: confine to credits/demo, make the boundary explicit in code. **Now has a second surface:** any branching market generates near-misses structurally at every roll — that is why the Paseome settlement rule REFUNDS untaken branches rather than writing them off (§3 decided rows below). Unchanged pending your call. |
| **Promote `main` to production** | `vercel.json` sets `git.deploymentEnabled.main = false`; production deploys are manual. |
| **`$MADx` supply** | Canon says 888,888,888 fixed. The deployed Arbitrum One contract is mutable/mint-on-purchase, cap 224,573,096, Pausable. Two candidate addresses in the archive (`0xb61ae772…fd18`, `0x6972370e…151f`). **Address resolved 2026-10-26: the founder confirmed `0x6972370e1caAA3624F37D7e87C28e1089D00151f` as the real `$MADx`; `0xb61ae772…fd18` is ORKx.** **Supply answered 2026-11-09, founder:** *"MADx total supply is 888,888,888 but only 270 280million in the token sale will be purchaseable."* So the **total supply is 888,888,888** (canon stands), and **270 million** (30.4% of the total) is the part **purchasable in the token sale** — the message read "270 280million", and the founder confirmed **270 million** the same day. **New conflict:** that figure is above the 224,573,096 cap the deployed contract carries and that `MADX_BETA.cap` enforces atomically in the beta ledger (`lib/madx-web2.ts:141-146`), so that cap — owner-modifiable per this document, not verified on-chain here — has to be raised, or another contract used, before the sale can sell its stated allocation. Which bucket of the distribution split the sale is stays open (the *Token distribution split* row). |
| **`0xb61ae772…fd18` is NOT `$MADx`** (on-chain, 2026-10-23) | Checked against Arbitrum One (42161) via Blockscout. That address is a **different ERC-20 entirely**: name **"Serpentine Orkain"**, symbol **ORKx**, 18 decimals, total supply **60.073728** tokens, **2 holders**, unverified source, creator `0x49755F66C877040f8EF7F307263F74C352830149`. It is not MADDEX, not MADx, and carries no 224,573,096 cap. It had been written into **three places as canonical** (corrected 2026-10-26): `contracts/madhat-core/DEPLOYED_ADDRESSES.md:7`, `verify/app/api/v1/cards/route.ts:36` and `verify/docs/CARD_CANONICAL_REFERENCE.md:20`. **Founder confirmed `0x6972370e1caAA3624F37D7e87C28e1089D00151f` as the real `$MADx` on 2026-10-26, and those three files plus the data-room page now carry it.** A Blockscout read of it the same day shows a **verified contract on Arbitrum One** (creator `0x4975…0149`), contract name `MyToken`, with no token record indexed — so MADx/MADDEX as symbol/name rests on the founder's confirmation, not on what Blockscout displayed. |
| **Chain topology** | Work targets Arbitrum One only, but canon restates Nova + One + HyperLiquid as founder-locked and `contracts/foundry.toml` still configures `arbitrum_nova`. |
| **Token distribution split** | April canon (35/20/15/10/10/10) vs March "vFinal" (45/15/15/15/10). *2026-11-09: the founder says 270 million of the 888,888,888 (30.4%) will be purchasable in the token sale. That matches no single bucket in either split, so which bucket the sale is, and which split holds, is still open.* |
| **O-V deck — 2 canon conflicts** | `MADdegen/OV-Deck-2026` says **"Wyoming L.C."** (slides 0, 7) against a **New Mexico** formation record filed 2026-03-25 — a legal-entity fact on an investor slide. And slide 3 reintroduces **"MAD Upshot"**, which canon bans; the deck is *newer* than the ban. *(A third conflict — the Creator Ladder — turned out to be the master doc's error, not the deck's; already corrected.)* |
| **React18 / Hono / HonoX** | Never clarified. `verify/` is already Next.js 16 + React **19.2.1** + Tailwind v4, live. Hono/HonoX appears once in the whole archive as a speculative Phase-4 API-gateway idea — not a frontend, not tied to React 18. |
| **Containerizing the platform** | Deferred by the 2026-08-18 decision to stay on Vercel — but **correct the reasoning, because the old one was wrong.** It was declined as "an architectural reversal for a Vercel-native Next.js app"; the coupling audit (Part VIII §1) shows the app is **not** Vercel-native. `next.config.ts` already builds `output: "standalone"` and its own comment names Cloud Run; total Vercel surface is one 44-line Blob adapter behind a pre-existing interface, one analytics import, three cron entries, and **zero** `process.env.VERCEL*` references. So containerizing is a config change, not a reversal — it is deferred for want of a reason to do it, **not** because it is hard. |
| ~~**Creator profit share — 28.8 / 40 / 60**~~ | **DECIDED 2026-10-23, founder:** *"There is a flat rake of 1.88% platform fee, creators take a sliding 28.8 to 40% and then a limited 4888 seats offering the rare and exclusive 60% VIP profit share exist."* So the **28.8% `User` rung is correct** — the creator floor, not a conflation; creators slide **28.8% → 40%**; and **60% is a VIP profit share capped at 4,888 seats**, not a creator rung. The 27 Aug "40–60%" statement is superseded. *Corrected 2026-10-23:* this row first said the creator ladder deliberately paralleled a "Shield 28.8 / 40 / 60 ladder" — the Shield stops at 40% (row below), so 60% exists only as the VIP seat. **Code diverges** — `CREATOR_LADDER` grants 60% as `CR8TR` by traction (34 markets + 888 followers) with no seat cap. One question before code moves: **how is a VIP seat obtained**, and does CR8TR traction still qualify for one? See §5. *Partly answered 2026-10-23 and 2026-11-09 — the Golden Ticket row below: a seat is bought as a Golden Ticket NFT.* |
| ~~**Golden Ticket & the VIP seat path**~~ | **DECIDED 2026-10-23, founder; recorded 2026-10-26 on the founder's word ("record them in the master"):** *"from the golden ticket event, if you have three markets that achieve 188K in volume"* — **each** market, not combined (*"three combined markets? where are you getting that from?"*); *"we're going to up the supply to 4888, the minimum desired conversion is 2888"*; and *"there is a sliding scale of 28 to 40%, that full sliding scale is still being worked out."* So: **Golden Ticket supply 2,488 → 4,888**, the same number as the VIP seat pool; **minimum desired conversion 2,888** (59.1% of supply); a holder converts to a **VIP seat (60%)** with **three creator markets that each reach 188K volume**; and the creator scale **between** 28.8% and 40% is **not yet set** — the engine's User 28.8% and MinorCreator 40% are its two end points, not the scale. **Answered 2026-11-09, founder:** *"VIP seat is obtained by purchase of a golden ticket (NFT), this campaign is for open beta launch."* So a seat is **bought** — as a Golden Ticket NFT — and selling the tickets is the **open-beta-launch campaign**. That settles *bought, earned or granted*, and fits `verify/content/madhatr/knowledge.md:549`, which already lists "Open Beta Golden Ticket event" as the stage after Closed Beta. **Still open:** is a purchased ticket **the seat itself**, or must its holder still convert it with the three-markets-each-≥188K test above (the 2,888 minimum conversion implies a step after purchase) · the price and sale mechanism · whether any route besides buying a ticket survives, and so whether `CR8TR` traction stops reaching 60% (lowers payouts) · which volume counts (notional, both sides — how Polymarket and Kalshi report — or cash at risk) · is the floor 28.8% or a flat 28% (the founder wrote "28 to 40%"; canon keeps 28.8% until told otherwise) · which platform "Lit" is. Sizing and benchmarks: PART VI §13 item 9. **Not in code yet** (§5). |
| ~~**MAD Shield — the scale**~~ | **DECIDED 2026-10-23, founder:** *"MAD Shield Stop Loss (28.8 to 40%), as well as, the Creator profit share (28.8 - 40%, vip 60%)"* and *"The MAD Shield also offers a scale."* The Shield is a **scale from 28.8% to 40%**: the 2–4% premium moves recovery continuously from 28.8% up to 40% (`calculateShieldPayoutFull`), and the staking tier caps how far up a holder can go — Bronze 28.8 · Silver 32.8 · Gold 36.8 · MAD Tier 40% (`STAKING_TIERS[].shieldRecoveryPct`). **40% is the ceiling; 60% is creator-side only.** Consistent with Part II.7 ("Never use again: Shield 40% / 60%") and the 7 Sep 2026 ruling recorded in the Build Ledger artifact. ⚠️ **Code diverges:** `SHIELD_RECOVERY_WHALE_PCT = 0.60` and `WHALE_SHIELD_ELIGIBILITY` still pay 60% to whale-eligible holders — removal is in §5 and needs your confirmation first, because it moves payouts. |
| ~~**Paseome — untaken branches**~~ | **DECIDED 2026-08-27: refund, do not write off.** Foresight refunds every untaken sibling at the leg roll; Hindsight writes off nothing because nothing there is ever unrealised. Two reasons and both hold: conditional markets fail when nobody will fund a bet that pays only if a *separate* event also occurs, and a refunded branch cannot be a near-miss. Encoded in `verify/lib/paseome.ts#settleFrontier`, tested in `paseome.test.ts`. |
| ~~**Paseome — frontier width**~~ | **DECIDED 2026-08-27: 3 to 5 branches.** Three keeps prices legible and liquidity deep; five matches the Five Faces simplex and the existing dial geometry; past five the top branch stops meaning anything. `FRONTIER_MIN`/`FRONTIER_MAX` in `verify/lib/paseome.ts`, enforced by a throw, not a comment. |
| ~~**Paseome — who authors a branch**~~ | **DECIDED 2026-08-27: gated, VIP *or* creator-ladder.** Eligible at `VIP_STATUS_MIN_MADX` (capital axis) **or** MinorCreator and above (creator axis). Deliberately a disjunction over two axes this engine keeps separate — Part II §7 and `gambit-game-math.ts` both state VIP is "never a creator tier", so they are evaluated and reported independently rather than merged into one score. `canAuthorBranch` in `verify/lib/paseome.ts`. **Extended 2026-10-23, founder:** *"this will be an open Conviction market for open markets, but this will also be offered to a lesser extent by the platform for different uses."* So creators author on the open market (gate unchanged) and earn their rung on the trees they open; platform-offered trees run `splitFee(volume, 0)` — no creator cut. Read as the product line Paseome sits in; settlement is unchanged (forward side still oracle-settled with refunds). |
| ~~**Paseome — official name**~~ | **DECIDED 2026-10-23: "The Paseome: Certain-UnCertainty"** — the capital U is deliberate (founder confirmed). *Foresight* / *Hindsight* are **not** product names; the sides are the forward side (family 7) and the counterfactual side (family 8), and `foresight`/`hindsight` survive only as internal labels (`PaseomeSide` in `verify/lib/paseome.ts`). Applied to `docs/product-sheets/PASEOME.md` v1.2 and the published artifact v1.2 (repo copy `docs/product-sheets/PASEOME_ARTIFACT.html`). |
| **An old guest pair restored on purpose** (founder, 2026-10-27) | At the founder's request one of the original committed guest pairs was added back to `GUEST_LOGINS` (production + preview) beside the current login. `proxy.ts` treats every committed pair as **burned**: they are in this public repo's history, so anyone who reads it can sign in. Rotate its password, or remove it, once it has served its purpose. Live on previews; production picks it up only on its next redeploy (the agent's redeploy was refused by the permission classifier). |
| **Repo hardening — the settings only an admin can change** (added 2026-10-27) | Agents are refused repository-settings writes (proxy 403), so these four are yours: (1) **merge #170**, which removes the four plain-text guest pairs from the default branch's live `proxy.ts`; (2) **Settings → Branches → default `main`**, then retire `The-MDC`; (3) **Settings → Advanced Security → enable "non-provider patterns" and "validity checks"** (secret scanning and push protection are already on; generic passwords like the old guest pairs are only caught with non-provider patterns); (4) **visibility private**, the only thing that stops outside code scanning, which needs Vercel Pro first (Hobby refuses private org repos). **History cannot be cleaned from here.** A real purge is `git filter-repo` over every ref, a force-push of all branches (breaking every open PR and clone), and a GitHub Support request to drop cached views; forks and anything already scraped keep the old values regardless. Rotating is what actually closes it. |
| **One guest login per investor** (added 2026-10-27) | The capture guard watermarks every page with the signed-in guest's name, so a leaked screenshot names its source — **but only if each viewer has their own login.** Today every VC shares one pair, so a leak traces to "everyone". `GUEST_LOGINS` already takes many pairs (`a16z:…,paradigm:…`). Recommendation: one pair per firm, plus a founder login listed in `CAPTURE_ALLOWED_USERS` so you can still screenshot the app for the deck. |
| ~~**Delete 31 merged branches**~~ (added 2026-10-27; **superseded 2026-11-16 by the measured list in Workstream S, S0 item 11**) | *Original row, kept for the archive-tag advice:* Of 76 branches, **31 have zero commits that are not on `main`** (`compare/main...<branch>` → `ahead_by: 0`), so deleting them loses nothing: `MAD-Gambit-Concierge`, `mad-mpp-2.24`, `production-optimizations-and-env`, `claude/{boardy-investor-presentation-jxuj26, custom-perpetual-concepts-g1aa4s, headlines-engine-one-liners, mad-perps-product-sheets-and-economics, main-node24-cron-removal, master-maths-chain-ruling, maths-engine-room-ship-ai67e6, sharp-cori-zyz0g9}`, `docs/{neon-key-rotation-runbook, neon-vercel-skill, perspective-shift-skill}`, `feat/{auth-identity-schema, satire-engine-upgrade, six-category-rail, supergrok-skills-guardrails}`, `fix/{neon-branch-cleanup, speed-insights-optimization}`, `vercel/install-vercel-speed-insights-mb0ra7`, and `vercel-agent/{add-db-health-endpoint, fix-deployment-health-checks, hub-screenshot-polish, neon-customer-schema, neon-nextjs-wiring, optimize-device-frame, production-audit-fixes, public-db-health-check, secure-madx-routes, update-next-proxy}`. A further **39 out-of-date branches** (§7) should go too, each tip kept first as an `archive/<name>` tag so it stays recoverable. Agents cannot do either: branch deletes are refused by the session's permission classifier and tag/ref writes by the GitHub proxy (403), so the founder runs the script handed over on 2026-10-27 (`gh api -X DELETE repos/The-MDC/MAD-MPP-2.23/git/refs/heads/<branch>` per branch). Keep `main`, `The-MDC`, `claude/demo-into-main`, `claude/demo-open-markets`, `claude/mad-gambit-enhancement-timeline-zdnx47` (#155) and the dependabot vite branch (#160 — `main` is still on vite 8.2.1). |
| ~~**The repo's default branch is `The-MDC`, not `main`**~~ ✅ *done 2026-11-09 (TD1)* (found 2026-10-27) | Every PR here targets `main`, but GitHub's default is `The-MDC` (7 commits ahead, 132 behind `main`). That is where new PRs point by default, what the CodeQL default setup scans, and what visitors see first. Recommendation: Settings → Branches → switch default to `main`, then retire `The-MDC`. |
| **One ask — five versions are in circulation** (added 2026-10-27) | Same week, five different numbers: canon **$1M–$2M @ $12M pre** (min viable $688K); the 3-minute script **$1.48M–$2.48M seed**; the spoken spine **$250K–$500K bridge**; Q&A #8 **$400K**; the bridge allocation **$668K** in its heading and tranches (T1 $368K + T2 $300K) but **$680K** in its line items (210 + 120 + 110 + 70 + 65 + 60 + 45); and the in-app whitepaper sheet (`components/whitepaper-sheet.tsx`) a third structure, infrastructure $15–20K + bridge $300–500K + seed $1.24M–$2.48M. An investor who hears two of these in one call will ask which is real. Recommendation: one bridge number with milestone tranches, and the seed range quoted only as "the next round". Founder's call; no copy was changed. Also reconcile the $12K gap: trim contingency to $53K or raise T2 to $312K. |
| **Pitch claims the code does not back yet** (added 2026-10-27) | (1) Q&A #2, *"the coefficients and the classifier are server-side"*: **the repo was public** (`visibility: public`; the founder made it private on 2026-11-18, which is why Vercel Hobby now refuses to deploy it) and `lmsr-book.ts` deliberately runs the same pricing in the browser, so every coefficient is readable today. Making the repo private needs Vercel Pro (Hobby refuses private org repos — §4). (2) The spoken spine, *"funded by rates that track how the crowd's conviction moves"*: `lib/perp-reports.ts` says **"No funding rate"** on purpose. (3) *"email, one click, no wallet"*: sign-in is SIWE wallet or a guest pass; ERC-4337 is still open (§5). (4) *"paid on chain"* at 28–40%: the contract pays a flat 40% (§5). (5) The MADConv slide formula shows five terms the engine does not multiply (PART VI §2). Either change the line or build the thing before the next call. |
| **Define π and the satire term in MADConv** (added 2026-10-27) | The full formula has been on slides since August; π is defined nowhere and `satire` has no multiplier, so it cannot be wired. Two definitions, then it is a half-day of code plus tests. |
| **`config-drift-checker` — which of three things did you mean?** (carried from the 2026-10-23 engine-room close-out; added 2026-11-09) | You asked to implement `https://github.com/jameskomo/config-drift-checker`; it was never actioned. `MADHATs-Claude-Enhancement` already ships `scripts/check-config-drift.py` (exit 0 clean / 1 drift / 2 unreadable) **and** `scripts/test_config_drift.py`, wired into `hermes-verify.ps1` ‹verify› — that repo is not checked out here, so this is the close-out's reading of it. So the real question is: adopt the upstream tool there, port the existing checker into `MAD-MPP-2.23` to watch `vercel.json` / workflow / env drift, or something else? One sentence from you avoids building the wrong one. |
| **Held: batch POST to the satire engine** (founder's hold, billing; carried from the same close-out, added 2026-11-09) | Your hold, not a blocker. Listed so it is not mistaken for forgotten work. |
| ~~**Database: Neon → Supabase**~~ | **DECIDED 2026-11-02, founder:** *"ensure the backend on supabase and the github and vercel are setup, optimized and synced, ensure all three stay within current free tier limits."* The database moves to Supabase (Free); Vercel and GitHub stay. Supersedes the database half of the 2026-08-18 row below; the app keeps `pg` Pool + Route Handlers (ADR-008 is about the access pattern, not the host). Steps and limits: §4, "Free-tier platform setup". |
| ~~**Leaving Vercel**~~ | **DECIDED 2026-08-18: stay on Vercel + Neon.** Founder's call, and the audit supports it. Part VIII is retained as a **contingency plan, not a pending recommendation** — see the note at its head for what would reopen it. |
| **Maths decisions waiting (2026-11-19)** | M1: α from net open interest (changes prices). M2: normalise the conviction exponents to degree 1, or keep 4.70 and cap positions. M4: lift the 2%–4% Shield band so price equals risk, or keep it. M5: funded staking share, or the fixed ladder. M6: what a leg roll carries, and what "b rising beyond a knee" means. M7: a scalar or binned maker for S. Nothing is applied until you choose; the libraries are ready for each answer. See "State of the maths items". |
| **Fee distribution, settled (2026-11-19)** | Founder ruling: the community's 28.8% of platform **net** is paid to the community treasury, after the creator's cut off the gross (`splitFee`). The older 35% Ops / 25% Shield / 10% Burn / 30% Community split is superseded. **Still to do:** bring `BondingCurve.sol` (`OPS_SHARE = 3500`) into line, and set how the protocol's remainder divides between operations, the Shield pool and burn. The Furnace burn is a cap of up to 4.9% of supply per 30 days, subject to change and market conditions. |
| **DAO-phase readiness (ruled 2026-11-19)** | Make the bond curve ready to go live on mainnet, and quadratic voting and futarchy enforcement ready for the DAO phase. Later, with the DAO build; not started. The per-card APYs and the APY cap must be re-derived from the current maths, projections and research so they survive data-room diligence; the Q2 2027 TGE dates and the BASE badges are removed. |
| **Repo is private, Vercel is on Hobby (2026-11-19)** | The founder made the repo private; Vercel Hobby refuses private org repos, so every Vercel check on every PR fails ("Account is blocked") and nothing deploys from Git. Upgrade the team `MAD-MPP` to Pro, or reopen the repo. Reopening exposes the whole history: run a full-history secret scan and review `docs/boardy/`, `PROJECTS/investors/` and Part 0 first. |
| **Deck leftovers (rulings given 2026-11-19)** | Ruled: conviction deck slide 08 recomputed from the model revenue range and Appendix C's "APY cap 68%" replaced, on a copy republished as a separate artifact (the website deck is not edited); Epiphany's gate text and Appendix D's counts stay open. Data room: per-card APYs and the APY cap re-derived, "Bond Curve live" and "quadratic voting now live" reworded to ready-for-DAO-phase, the 10% fee burn replaced by the 4.9% cap, TGE dates and BASE badges removed. Being applied in the site repo and on the deck copy: verify the site PR merged and the artifact republished before treating any of it as done. Legacy `PROJECTS/platform` HANDOFF and SPRINT files are corrected (four tiers, 1.88% rake) in PR #240. |
| **Card art generator — offline tool or in-app job? (2026-11-20)** | The founder wants it "coded into the codebase". Today it is `tools/card-art/`: offline, needs a GPU, nothing imports it (Workstream E). Options: (a) **finish it as a tool**: requirements, README, tests, a CI job, and a step that writes approved images into `verify/public/cards/` and runs `gen-card-art.mjs` (recommended first: no billing, no runtime risk); (b) **an admin-only job** that calls a hosted FLUX endpoint (about $0.01 an image on the prototype's own estimate ‹verify›) and returns an image plus its sidecar JSON for review, never auto-minting; (c) both, (a) then (b). (b) needs your word because it spends money and Vercel cannot run FLUX. Committed art (25 of 152) is never overwritten without approval. |
| **GamBits: answered 2026-12-01, and what is still open** | **Answered by the founder:** the reserve is **10,000,000,000 GamBits** in an admin-only vault and every payout comes from it; **100,000 GamBits = $10 worth of $MADx** (swapped through the platform's own swap); earned through activity, pinball first; the flat **1.88%** applies to P2P and every fee; **no Ontario or Canada legal review** (strictly US, a New Mexico LLC); buying is **3 buys and $500 a month per profile, not transferable, credited at 50%** with a disclaimer the buyer accepts, switchable off for the whole platform and on per tier (User to Creator VIP). **All built** (Workstream G$) and **off until you switch it on** in `/admin/gambits`. **Still open:** **P3** rename GamBits or the strategy-deck "gambits" (the word already means the card game in code); **P5** are Mild / Spicy / Scorched right, and do Spicy and Scorched need an age gate; **P6** recorded voice or text-only (text-only is built); **P7** who approves the daily headline; **a fiat payment provider** (the purchase flow is built to be confirmed by a signed webhook; no provider is chosen); **the $MADx price** the swap uses (you set it in the admin; swaps refuse a price older than 24 hours); the **daily budget** (0 pays nothing); and **US counsel** on the earn, purchase and swap design is still prudent even though Ontario is out of scope. |
| **`/api/v1/madx/buy` has no per-wallet limit (bug hunt, 2026-12-01)** | The placeholder purchase mints free beta credits, up to 100,000 a call, 10 calls a minute per IP per instance, with no lifetime limit. One wallet can drain the 224,573,096 beta cap in about 4 hours, after which welcome grants, buys and staking claims fail for everyone. Options: (a) a per-wallet lifetime limit using an existing number (100,000, the current `maxBuyPerTx`); (b) leave it for the closed beta and watch `madx_supply`; (c) return 503 until real checkout (Workstream U, U6). Not changed: it is a product number. |
| **Compliance posture, US only (2026-12-01)** | Founder: strictly US-based (New Mexico LLC), so Ontario and Canada review is **not required** and the purchase flow is closed to every country but the US by default (`GAMBITS_PURCHASE_COUNTRIES`, read from `x-vercel-ip-country`). The Dev Scope's other controls still stand as work (Workstream U): KYC tiers, sanctions screening, per-state geofence by market type (`regulatory_class` from 0029 is the hook), GDPR/CCPA export and delete, an age rule. Which US states restrict prediction markets or paid-for points is a US counsel question, not an Ontario one. |

---

## 4 · Blocked on access no agent has

| Item | Blocker |
|---|---|
| **Neon three-database merge** | `mad-mpp-2-23-postgres` (target), `Neon-DB-MADMPP`, `neon-sky-park`. Ordered procedure + read-only inspection SQL in **Part II.5 below**. Agents cannot reach `*.neon.tech` (403) or TCP 5432. Until this completes there is **no single source database**, so "sync the DBs" has no well-defined target. Correct sequence: merge → `npm run schema:verify` → commit any drift as `verify/sql/0016_*.sql` (**0015 is taken** — see Part II.5). Schema-as-code is already complete: 15 migrations + `schema-verify.mjs` checking the ledger, pgvector and 39 named tables. |
| **Generate the two `.lock.yml` files** | `gh aw compile`, then commit `agentic-security-review.lock.yml` + `agentic-quality-review.lock.yml`. Until then **both AI review gates are configured but never run**. The Actions `GITHUB_TOKEN` is *correctly* forbidden from writing `.github/workflows/` — needs a human push or a session with real push credentials. |
| **eslint / eslint-config-next / @types/node realignment** | `eslint-config-next` is pinned at **15.4.5** while `next` resolves to **16.2.9** (and it's the only dep without a caret); `eslint` is **8.x, EOL** — config 16.x wants ESLint 9 + flat config, so those two move together; `@types/node` is **20.x** against `engines.node: 22.x`. Needs a lockfile regen — the sandbox 403s the npm registry, and hand-editing `package-lock.json` breaks `npm ci` on every job. Because Lint is report-only, the stale config is silently under-checking a Next 16 codebase rather than failing. |
| ~~**GitHub Actions refusing to run jobs**~~ | ✅ **RESOLVED 2026-08-24.** Secret scan ran a real 21-second job and passed on PR #137 — a runner was assigned, versus the 2–3 second refusals of the outage. Outage window was **2026-08-16 08:07 → 2026-08-24 ~16:18**. Two consequences remain, below. |
| **Audit what merged during the Actions outage** | 🟠 **#105, #108 and #131 all merged with no CI.** Nothing gated them — not type-check, build, unit tests, secret scan or the guard. #108 restructured CI itself and downgraded `actions/checkout` v6→v4; #131 re-enabled production deploys from `main`. Re-run the gates against `main` and read those two diffs properly. |
| **Orphaned `queued` runs** | 🟡 Runs from the outage window sit permanently `queued` and will never complete — `ci.yml` #264/#265/#267/#268, `placeholder-guard.yml` #316/#318/#320/#321. **They are stale artifacts, not live failures.** Do not diagnose from them; judge CI health only by runs created after 2026-08-24 16:18 UTC. |
| **Vercel deploys are failing for the whole repo — plan/account, not code** (found 2026-10-23) | Every deploy from this private org repo now fails two commit statuses: `Vercel – mad-mpp-2-23` → *"Cannot deploy from a private GitHub organization repository on the Hobby plan"*, and a second status reading **`Account is blocked.`** Reproduced on two separate commits of a **docs-only** branch, so nothing in a diff can clear it. **What changed:** the last successful deploy (`18216a0`, #143, 2026-08-27) ran under Vercel team **`madgambit`** (`teamId: team_TgoOJAiilwZ3I3LPyD2FcNZm`, preview host `…-madgambit.vercel.app`); the failures are under team **`MAD-MPP`** (`mad-mpp`), and `list_teams` on the authenticated account now returns `mad-mpp` / `team_ThJlmLcaIliE23YywpmA7uQf` as the **only** visible team. The project looks reconnected to a different Vercel team that is on Hobby and flagged blocked. Consequence: `vercel.json`'s manual-production-deploy arrangement has nothing to deploy with. **Action, in order:** clear the `Account is blocked.` state (the two may share one cause), then either upgrade `mad-mpp` to Pro or point the GitHub integration back at the team that was deploying in August. **Update 2026-10-27:** the block cleared. Production is `dpl_BsWXEZEgdTdbDpg9dNBcpW9LW5dG` (commit `e193506`), promoted via the REST API and served at `mad-mpp-2-23-two.vercel.app`. Hobby still forces **daily-only crons** (the 30-min `ingest/gdelt` schedule was dropped to deploy) and forbids commercial use — Pro remains the fix. The beta gate, logos, MADHAT'r knowledge and the anti-scrape layer (PR #169) are **not** in production yet. **Update 2026-11-03:** only the deploy path cleared. A `Vercel` status reading `Account is blocked.` still posts on every commit, and it does not come from `mad-mpp-2-23` (that project has no Git link). See the free-tier row below for its source and the fix. |
| **`madgambit.fun` DNS** (added 2026-10-27) | Nameservers are Unstoppable Domains (`ns1/ns2.unstoppabledomains.com`); the domain is unverified in Vercel. At UD: TXT `_vercel` = `vc-domain-verify=madgambit.fun,e26d3084d6b5ce9a770e` and `vc-domain-verify=www.madgambit.fun,552a8c7e035deef03fc1`; A `@` → `216.198.79.1` and `64.29.17.1`; CNAME `www` → `71d7e4a407ecce18.vercel-dns-017.com`; turn UD forwarding/parking **off**. |
| ~~**The Crystex fair-launch total supply**~~ | You pointed at the Crystex campaign as the source of the real total supply (`app.crystex.app/campaign-details/e8ad5674-e209-4894-970a-c2ada023e4be`, linked from `DEPLOYED_ADDRESSES.md:10`). **`app.crystex.app` is egress-blocked from the agent container** — the proxy refuses it outright, so no agent can read that page. **ANSWERED in chat 2026-11-09:** total supply 888,888,888, with 270 million purchasable in the sale (§3, `$MADx supply` row) — so the page is no longer needed for the total. It would still cross-check the campaign's own numbers. |
| **Run migration `0016`** | `verify/sql/0016_market_book.sql` shipped in #139 and merged, but **has never been applied.** Until `npm run migrate:deploy` runs from a DB-connected session, the market book, the price tape and the paid pack-mint all silently fall back to their demo paths. `npm run schema:verify` should report every table afterwards (the old hand-written **41/41** list was retired — it reports `N/67` from `sql/` now; Workstream G1). Agents cannot do this — `*.neon.tech` and TCP 5432 are blocked. |
| **Set `REGISTRAR_TOKEN` in Vercel** | Complaint resolution (`POST /api/v1/registrar/complaint?resolve=1`) was moved off session auth onto a shared registrar credential (#143, merged). It **fails closed**: with the env var unset the route returns 503, by design. Until you set it, complaint resolution is unavailable in production. |
| **Switch on the admin suite, support, beta and logs** (added 2026-11-02) | Code shipped in the `claude/admin-suite` PR; it is **off until configured**. (1) Set in Vercel production: `ADMIN_MASTER_EMAIL`, `ADMIN_MASTER_PASSWORD_HASH`, `ADMIN_SESSION_SECRET`, `AGENT_SIGNING_SECRET`, `SIGNUP_SHIELD_SECRET`, `MEMORY_PEPPER` — the values, and the master password, are in the founder's Desktop file *"MAD Gambit admin login.txt"* (never in the repo or chat; only the password's scrypt hash goes to Vercel). (2) Run `verify/sql/0018`–`0025` (admin users, insights, agent control, agentic, support/beta, concierge memory, information-market logs, chat files / verified email / account flags). (3) Optional: `BETA_PHASE` (closed · open · ga, default closed), `BETA_CAPACITY`, `RESEND_API_KEY` + `REPORT_FROM` for the Monday report email to nick@madgambit.fun, `AGENT_MODE` (normal · defended · off — the hard kill switch), `PRIVATE_BLOB_READ_WRITE_TOKEN` for the **private** Blob store (now connected) (concierge uploads over 4 MB, up to 25 MB; smaller files work without it), `MALWARE_SCAN_URL` (+ `MALWARE_SCAN_TOKEN`) for an optional antivirus hop that fails closed. Profile email verification also needs `RESEND_API_KEY` + `REPORT_FROM`; without them nobody can verify an email, so nobody reaches the 90% that unlocks uploads. Staff accounts are **madgambit.fun / madgambit.io only**, enforced at creation, sign-in and every request. All new crons are daily or weekly, inside Hobby's limits; the once-a-minute ticker poll runs from the open tickers themselves, not a cron. |
| **Free-tier platform setup — Vercel, GitHub, Supabase** (added 2026-11-02) | **Vercel (Hobby, team `MAD-MPP`).** Hobby cannot connect a project to a repo owned by a GitHub **organization** (docs, "Limits"), so `mad-mpp-2-23` has **no Git link**: it deploys only through the CLI or the workflow below. **The red `Vercel` check on every PR (`Account is blocked.`) is not this project** (corrected 2026-11-03; this row first said it was). It is posted by a project in another Vercel account that is still Git-connected to the repo, and that account is blocked. The repo's deployment records (checked 2026-11-03) place every stale project in team **`madgambit`**, the team that ran this repo's deploys in August (row above): a second `mad-mpp-2-23`, `mad-mpp-2-23-kyxg`, `mad-mpp-2.23` (host `mad-mpp-223`) and `madgambit-frontend`. They last deployed between 2026-07-02 and 2026-08-28, and MAD-MPP's `mad-mpp-2-23` supersedes them all. (`mad-mpp-2-23-j3pu`, last seen 2026-09-05, was in MAD-MPP and is already gone.) No agent can reach team `madgambit`: the CLI and the Vercel connector both see only MAD-MPP. **To clear it, the founder** signs in with the Vercel login that belongs to team `madgambit` and deletes those four projects, or disconnects Git on each (Settings → Git → Disconnect). Failing that, remove this repo from the Vercel GitHub App's repository list, which also drops Vercel Agent Review here. Their seven auto-created GitHub environments (`Preview`, `Production`, and the `kyxg`, `j3pu`, `mad-mpp-2.23` and `madgambit-frontend` ones) hold 0 secrets, variables or protection rules, and no workflow uses them. Delete them under repo Settings → Environments; an agent's deletion was refused as irreversible. Keep `Preview – mad-mpp-2-23` and `Production – mad-mpp-2-23`. It blocks nothing, since `main` has no required checks, but never make `Vercel` a required check. Fix shipped: `.github/workflows/vercel-deploy.yml` builds with the Vercel CLI and deploys the prebuilt output (the "full-featured pipeline" from Vercel's Azure Pipelines guide, on GitHub): PR → preview + URL comment; push to `main` → staging preview; production only by manual run or `VERCEL_AUTO_PRODUCTION=true`. Repo variables `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID` are set; **you add the secret `VERCEL_TOKEN`** (Vercel → Account Settings → Tokens, scope MAD-MPP) — agents may not create credentials. Until that secret exists, the green `deploy` check on every PR is a skip, not a deploy (its log says "Vercel deploy skipped"). The repo was public when this was written (private since 2026-11-18), so Actions minutes were free then. A **private** Blob store `mad-gambit-private` was created and connected as `PRIVATE_BLOB_READ_WRITE_TOKEN` (the old `mad-gambit-blob` store is public and empty; uploads and portraits now use only the private one). **Env vars:** run `node C:\Users\nicholasjmcleod\mdc-raw\set-vercel-env.js` — it reads the local, git-ignored env files and upserts the admin secrets, the NIM key and the feature switches without printing them (the agent's run was refused by its permission classifier). Hobby limits in play: 100 crons/project (daily), 300 s functions, 100 deployments/day, Web Analytics 50k events/month (collection pauses, never bills), Speed Insights 10k events/30 days, Blob 1 GB · 2,000 advanced ops · 10,000 simple ops · 10 GB transfer (overage locks Blob for 30 days; `BLOB_DAILY_UPLOAD_CAP`, default 30, keeps uploads inside it). **Supabase (Free):** 2 active projects, 500 MB database, 5 GB egress, 1 GB storage, 50k MAU, pauses after 7 days without activity (the daily crons touch the DB, so it stays awake). Steps, in order: `supabase login` (only you can) → create one project in `iad1`'s nearest region → run `verify/sql/0001`–`0025` → copy data from Neon with `pg_dump --data-only` → set `DATABASE_URL` to the **transaction pooler** (port 6543), `DATABASE_CA_CERT` to Supabase's CA PEM (`lib/db.ts` keeps certificate verification on and needs it), `DB_POOL_MAX=5` → redeploy → retire the Neon vars. |
| **Supabase migration — status 2026-11-02** | **Done:** the existing Supabase project **MADGambit-MMP** (`znsnbisfcxaafkayhalx`, us-east-1, Free) now holds the full schema, `verify/sql/0001`–`0026` (68 tables, recorded in `_migrations`), and all 86 rows from Neon (8 markets, 15 GDELT signals, 32 whitelist names, 6 customer accounts + 6 logins, 8 audit entries, 3 beta sign-ups, seed rows), counts verified table by table. `0026_supabase_lockdown.sql` turns RLS on for every table with no policies and revokes the API roles, so the publishable key reaches nothing; the app's server connection is the owner and unaffected. **Neon survey:** it had only 0001–0014 applied (0015–0017 never ran there), pgvector, an unused `neon_auth` schema (0 users) and no functions or views beyond pgvector's, so nothing in Neon was missing from the repo. The Neon database is managed through Vercel's integration, not the founder's own Neon org (which has no projects). **Remaining, in order:** (1) ~~merge and deploy #189~~ **done 2026-11-03 UTC:** #189 + #190 merged as `44312bf` and promoted to production (`dpl_FuHSSRqzkGdxWUMhXStZmUEpH43a`); (2) point Preview at Supabase with the committed script `verify/scripts/vercel-db-env.mjs` (inputs `DB_URL_POOLED`, `DB_URL_SESSION`, `DB_CA_PEM_FILE` from the environment; `--dry-run` first; it detaches Preview from the shared Neon entries without touching Production's, then asserts that every other entry kept its id and targets; Production needs `--target production --i-understand-this-is-production`) — it replaces the untracked helper that used to live in `mdc-raw`; the credential should be a dedicated role (`app_preview`, `LOGIN BYPASSRLS`, DML only) rather than the `postgres` password, because the app relies on RLS-bypass with the lockdown in `0026`; (3) redeploy; (4) once healthy for a week, remove the Neon integration and its vars. **Neon is still production's live database** (checked 2026-11-03: `DATABASE_URL` was last set 2026-09-05 by the integration, and no `DATABASE_CA_CERT` exists), so deleting it before steps 2–3 takes `madgambit.fun` offline. Rows written to Neon after the 2026-11-02 port (beta sign-ups, audit entries) must be re-copied to Supabase before it goes, so compare table counts first. Deleting it is the founder's action: Vercel → Storage → the Neon database → Settings → Delete, then remove the integration's `POSTGRES_*`, `PG*`, `NEON_*`, `VITE_NEON_AUTH_URL` and `NEON_AUTH_BASE_URL` vars. The pooler presents **Supabase Root 2021 CA**; the copy at `mdc-raw/supabase-ca.pem` matches the served root's SHA-256 fingerprint. **Re-verified 2026-11-09 (live queries, not recalled):** Supabase holds 68 public tables = the 67 that `verify/sql` creates + the runner's own `_migrations`; the app ledger lists `0001`–`0026`; Supabase also carries a `mad_0026b_revoke_public_function_execute` migration that was never committed — now `verify/sql/0026b_revoke_public_function_execute.sql` (idempotent REVOKEs). Security advisors show no warnings; the 68 INFO items are "RLS on, no policy", which is the intended lockdown. **⚠️ Trap: Preview shares Production's database.** `vercel env ls` shows `DATABASE_URL` (and the `PG*`/`POSTGRES_*` set) in BOTH Preview and Production, last set 65 days ago by the Neon integration, and no `DATABASE_CA_CERT` or `DB_POOL_MAX` in either — so any preview deployed today reads and writes production's Neon database. Do not deploy a preview until step 2 has run (it sets Preview first). GitHub side: only `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID` are correct; `NEON_API_KEY` (secret) and `NEON_PROJECT_ID` (variable, placeholder value) are stale, and `VERCEL_TOKEN` is absent, so the `Vercel deploy` workflow still skips. **Neon retirement — founder asked 2026-11-09 for "migrate it, then wipe it out"; it is DONE only when every box below is true, each with its check:** ☐ Neon's rows are on Supabase (`NEON_URL=… SUPABASE_URL=… node verify/scripts/neon-to-supabase.mjs` exits 0 with no "Neon has more" lines; run `--apply` first if it does not) · ☐ Preview points at Supabase (`node verify/scripts/vercel-db-env.mjs --dry-run` shows no shared Neon entry for preview) and a preview build answers `/api/v1/health/db` · ☐ Production points at Supabase (same script, `--target production --i-understand-this-is-production`), redeployed and promoted, `https://madgambit.fun/api/v1/health/db` ok and a sign-in works · ☐ a week of healthy traffic · ☐ the Neon database is deleted and the `POSTGRES_*`, `PG*`, `NEON_*`, `VITE_NEON_AUTH_URL`, `NEON_AUTH_BASE_URL` variables and the stale GitHub `NEON_API_KEY` / `NEON_PROJECT_ID` are removed. **What stops an agent today (2026-11-09):** Production's `DATABASE_URL` is a legacy Vercel *Secret* (`vercel env run` reports "30 Secret values cannot be pulled"), the Neon database is not in the founder's Neon org (0 projects, 0 recoverable) nor listed by `vercel integration list --all`, and creating a Supabase database credential was refused by the permission classifier — so the connection strings must come from the founder (Vercel dashboard → Storage → Neon, and Supabase dashboard → Database), set as shell variables and never pasted into chat. |
| **Founder-gated ops** | Rotate/confirm `NEON_API_KEY` · attach `madgambit.io` · GitHub Advanced Security toggles · push `v2.24-constellation` · Phase-4 named-subject gate (KMS choice, `MADPortraitKeyRegistry` deploy, 6 signed `registry_readiness` rows). |
| **Vercel Pro (2026-11-19)** | Only the account owner can upgrade the team `MAD-MPP` (https://vercel.com/mad-mpp?upgradeToPro=github-private-org-to-hobby). Until then every PR shows failing Vercel checks and no Git deploy runs. | 

---

## 5 · Build queue, in dependency order

Full detail — file paths, exit criteria — in ****Parts III–V + Workstream B below****.

| Phase | Item | Effort |
|---|---|---|
| **T1** | **One tokenomics engine — close the perp/stake bypass.** 🟡 **Phase 1 landed 2026-10-23** (`perps/convict` + `faces/stake`): `stakeConviction` now debits `madx_accounts` through `spendWithin(client, …)` **inside its existing transaction**, takes the §6 fee via `splitFee` (1.88%, `creatorShareBps: 0` — a perp slot has no per-market creator), puts the **net** on `perp_positions.conviction` and `perp_markets.volume`, and returns `StakeResult | StakeFailure` so the routes answer **402** for a short wallet and **400** for a bad amount instead of collapsing both to 400. The §6 split is **computed and recorded in the ledger note, never distributed** — deciding a destination would silently resolve §13 item 7. `convictionCost()` is split out as a pure function so the money maths is testable (`lib/perp-store.test.ts`, 10 assertions); the transactional half needs a live Pool and cannot run under vitest. `round6` is now exported from `madx-web2.ts` so a caller cannot round differently from the ledger. 🟡 **Phase 2a landed 2026-10-23** (`shield/opt-in`): `shield_positions.premium_paid` was a column that lied — the route wrote the §5 premium and debited nothing, so every payout and revenue figure derived from it counted money nobody had paid. New `chargeAndInsertShieldPosition` charges and inserts in one transaction; 402 with `premiumDue` when short. `insertShieldPosition` kept, unchanged. **✅ Phase 2b landed 2026-11-09 (PR #200) — `zeitgeist/auction`.** The sealed-bid deposit now has its whole lifecycle, which is why it was held back until it could ship as one piece: **debit on commit** (`spendWithin`, in the same transaction as the bid insert — insert first, so the unique index serialises a replay; a short wallet gets **402** `depositDue` and no bid row), **refund on reveal** (`refundWithin(client, …)` in `madx-web2.ts`, ledger kind `refund`, already permitted by `sql/0008` — no migration; winners get the bond back too, it is a bond against not revealing, not a part-payment), **forfeit on no-reveal** (nothing moves — the debit at commit already left the account and there is no treasury account until CF1 — `slot_bids.status = 'forfeited'`). The clear is **one transaction** (`lib/slot-auction-store.ts#clearAndSettle`: auction row and bids `FOR UPDATE`, `cleared_at`, every refund, every status), where it used to be four unwrapped `pool.query` calls. **Refunds are looked up, not assumed:** each pays what its commit-time `spend` row took (`depositNote` is the join key), so a bid committed before this change — `deposit` recorded, nothing charged — settles its status and mints nothing. A revealed-and-outbid bid now ends `refunded` (it used to stay `revealed`; `status` is free text, no CHECK). Evidence: `lib/slot-auction-store.test.ts` (29 tests: the three terminal states, conservation, clear-twice, mid-refund failure rolls back, legacy bid never mints), mutation-checked; `tsc` clean, `vitest` 754/754. **What it does not prove:** the tests run against `lib/testing/fake-ledger-pool.ts`, an in-memory pool that proves the ledger *logic* but is not Postgres — a SQL typo would pass there; CI has no database. **Watch the first real clear.** **🔴 Phase 2c — the winner's clearing price is still not collected, and nothing starts it without a policy.** `clearAuction` computes a uniform `clearingPrice` every winner pays; no code debits it, so a slot is free today. Charging it at clear time needs an answer to "what if the winner cannot cover it now?" (void the win and re-clear with the next bidder · charge the deposit and mark a debt · require the full bid escrowed at commit instead of 10%), and where it goes until CF1 gives the platform an account. A product decision, not an engineering one. **✅ Phase 3 landed 2026-11-09 (PR #208) — the ledger check in `verify/scripts/check-route-guards.mjs`.** Four assertions: registry hygiene (each `LEDGER_ENTRYPOINTS` module still exports its symbols, so a rename cannot blind it), registry completeness (any `lib/`/`app/` module importing a value-moving function from `madx-web2` must be registered — the next `perp-store` cannot be invisible), **12 pinned routes** that must keep calling a registered entrypoint, and unpriced value (a mutating route reading `amount|stakeAmount|deposit|premium|wager|payout|bid|spend` must call the ledger, carry `// LEDGER-FREE: <reason>`, or sit on the `KNOWN_LEDGER_FREE` ratchet). A call counts only if the symbol is imported from its registered module and called — `Array.fill` cannot satisfy it; comments are stripped by a scanner that skips string, template and regex literals (the first version's regex ate everything after a `//` inside a literal and could have hidden a monetary field — tested). **Proven to fail:** `lib/route-ledger-guard.test.ts` runs the real script against mutated copies of the real app (pre-T1 `perps/convict`, pre-2b auction route, a new route taking an amount, a renamed entrypoint, an unregistered wrapper, an empty tree) and asserts non-zero exit; the unmodified copy is the control. **Its first run found two gaps the T1 inventory did not list, now on `KNOWN_LEDGER_FREE` with their reason, not fixed:** `POST /api/v1/bets` records a bet and bumps `markets.volume` with **no debit** (legacy beside `markets/[id]/swap`; route it through `fill()` or retire it), and `faces/exit` `redeem` returns a **payout and credits nothing** while `perps/convict`/`faces/stake` now debit the stake — a staked position can be redeemed but never paid (needs the payout's funding source defined before a credit leg is written; this is the credit half of phase 1). Limit: a text scan, not type-aware — a ledger call through an unregistered re-export, a namespace import, or a monetary field named outside `VALUE_TOKENS` is not seen. `staking`/`tournament/match`/`cards/evolve` are compute-only (no DB write at all) and need a product call — real backend, or stop presenting their output as a position — not a ledger write. *(Founder requirement, 2026-10-23: "no perps or markets or other indicating it requires connection to tokenomics should be outside this engine.")* The **maths** engine is already single: `verify/lib/gambit-game-math.ts` has **~75 consumers** and is the only pricing/scoring source. The **satire one-liner** engine is also already single and already reaches perps: `verify/lib/satire-headline.ts#satirizeHeadline` is called by `app/api/v1/perps/family/route.ts:114`, `app/api/v1/news/satirical/route.ts:74` and `app/api/satire-engine/route.ts:260`. **The $MADx ledger is the one that is NOT single.** `lib/madx-web2.ts` has exactly **9 importers**: the eight `app/api/v1/madx/*` routes plus `lib/market-book.ts`. Everything else that takes or promises value writes its own state and never debits a balance — verified this session: `app/api/v1/perps/convict` → `perp-store.stakeConviction()` (`lib/perp-store.ts:688`) increments `perp_positions.conviction` and `perp_markets.volume` **with no ledger call, no fee, no book, no price tape** — conviction on a perp card is free; `app/api/v1/faces/stake` uses the same `perp-store` path; `app/api/v1/zeitgeist/auction` performed 7 writes through `lib/slot-auction.ts` and never debited a bid *(deposit fixed by phase 2b above; the clearing price is 2c)*; `app/api/v1/shield/opt-in` writes through `lib/shield.ts` and never charges a premium; `app/api/v1/staking`, `app/api/v1/tournament/match` and `app/api/v1/cards/evolve` are **compute-only** (no DB write at all) while the UI presents them as positions. **Fix shape:** `fill()` in `lib/market-book.ts` is the reference implementation — one transaction, `SELECT … FOR UPDATE`, `spendWithin(client, …)` so the debit joins the caller's transaction. Every path above should route its value movement through `spendWithin` the same way. Do **not** delete or relabel any of these routes. | 3–5d |
| ~~**0**~~ | ~~`open-pack` fairness bug~~ — **DONE.** Nonce derives server-side from `auth.owner` + persisted `customer_accounts.pack_open_count` via `lib/pack-nonce.ts`; `verify/sql/0015_pack_open_counter.sql` added; regression coverage in `lib/pack-nonce.test.ts`; `madxBalance` no longer read from the request body. | — |
| **B1-rest** | Octavian perps-deck container sizing. **Narrower than originally written:** `lib/instrument-chrome.ts` already exists and `perp-dials.tsx` already imports its canvas primitives. What is still inline is only the CSS *deck-shell* chrome (`borderRadius: 24`, `clamp(10px,1.4vw,16px)` padding, gradient + `boxShadow`), and only in that one file — so this is an extract-before-second-use, not the third copy-paste. Envelope sizing itself is fixed (Part 0 §2.1); the visual pass remains. | 0.5d |
| **1** | Perceived-performance foundations. **Partly done:** `app/error.tsx`, `app/global-error.tsx` and `app/loading.tsx` (skeleton, not spinner — reserves the grid footprint so arrival doesn't cause CLS) all shipped; none existed before. **Remaining:** `next/font`, `next/dynamic` code splitting (93 components / 19,455 lines ship eagerly today), image optimization. **Measure LCP/CLS before and after or it's worthless** — and note nothing in CI measures this, so it needs a real browser session. | 1–2d |
| **2** | Interaction feel: `useOptimistic` on mutations, haptics on the moments that matter, persisted audio mute (**default off**), focus rings (only 3 `focus-visible` vs 92 `aria-`). | 2d |
| **3** | VRF on Sepolia: seed-parameterize `openCardPack`/`attemptEvolution`, `contracts/src/MADRandomness.sol` on `VRFConsumerBaseV2Plus`, Foundry tests with a mock coordinator, async pack UX. Coordinator address + key hash marked **‹verify›** — read off live Chainlink docs, they were egress-blocked here. | 3–5d |
| **4** | VRF mainnet + **random juror selection** in `MADDisputeVoting.sol` (the most defensible non-obvious use — removes "who resolves this market" as a manipulation surface). | — |
| **B2** | O-V deck → exterior interactive experience, bound to `node-registry` state. Source is the **`MADdegen/OV-Deck-2026` repo** (`src/slidesData.ts`, structured, plus 8 ready-built interactive components) — *not* the older HTML export. Blocked on Part 0 §3's deck conflicts. | 4–6d |
| **—** | Security gaps. **CSP shipped, half-enforced by design:** `frame-ancestors` / `base-uri` / `object-src` / `form-action` are enforced (they restrict capabilities this app never uses, so they cannot break a page), while `script-src` / `style-src` — the two that actually stop XSS and the two that white-screen an app when wrong — ship **Report-Only**, because Next injects inline bootstrap, Tailwind injects inline styles, wallet extensions inject providers, and no browser exists in the agent sandbox to verify against. **Promotion to enforced is a two-line change once reports are quiet, and is the intended follow-up.** Review `connect-src` first: if `RELAYER_RPC_URL` is repointed at a dedicated provider, that host must be added or client-side wallet reads break. **ERC-4337 session keys remain open.** Anti-scrape/capture layer shipped on PR #169 (PART II §6, layer 9); the next real step there is Vercel Firewall bot rules, which a User-Agent check cannot replace. | — |
| **—** | Promote Lint / Slither / Dependency Review from report-only to blocking, once their backlogs are worked. | — |
| **—** | **Put the creator ladder on-chain.** `MADMarketFactory` pays `CREATOR_FEE_SHARE_BPS = 4000` (flat 40%) to every creator; canon and `splitFee` pay 28.8% → 40% by rung (and 60% on a VIP seat). Proposed shape: per-creator `creatorShareBps` set by an owner/registrar role, limited to {2880, 4000} now, read at resolution, plus a `vipSeatsIssued` counter capped at 4,888 once §13 item 9 is fully answered (the *how* is — bought as a Golden Ticket, 2026-11-09 — but not whether a purchased ticket converts). Needs Foundry tests (CI only — no `forge` in the agent container). The contract is merged, not deployed, so no live payout moves. Decide snapshot-at-creation vs rung-at-resolution first. | 1–2d |
| ~~**—**~~ | ~~**Rename "MAD Upshot" → MAD Gambit**~~ ✅ **DONE 2026-10-27 outside MASTER:** both in-app decks (mindmap title, section heading, SVG node), `ov-pitch-deck.html` slide 3, `AGENTS.md`, both Kotlin prompts and the MADHAT'r knowledge base. MASTER keeps its historical mentions. Original row: (founder, 2026-10-23). 17 occurrences across 7 files at `72a370e`: MASTER ×7, `verify/public/pitch/index.html` ×3, `madhats-gambit.html` ×3, `ov-pitch-deck.html` ×1, `AGENTS.md` ×1, and two Kotlin prompts in `master-maths/`. Investor surfaces first — slide 3's title is literally *"MAD Upshot: The Card Economy"*. Edit in context, not by sed (§7). | 0.25d |
| **—** | **Gate 60% on a VIP seat, capped at 4,888.** `CREATOR_LADDER` grants 6000 bps as `CR8TR` by traction with no cap; canon (2026-10-23) makes 60% a VIP profit share limited to 4,888 seats. Needs a seat registry, an issued-seat count enforced on-chain and in `splitFee` callers, and the founder's answers still open in §3: a seat is **bought as a Golden Ticket NFT** (answered 2026-11-09), but whether a purchased ticket *is* the seat or still converts, and whether `CR8TR` traction keeps reaching 60%, are not. If the ticket is the seat, the issued-seat count is the ticket's sold supply. **Moves real payouts — do not ship before those answers.** | 1–2d |
| **—** | **Golden Ticket → VIP seat qualification, record-only.** Pin `GOLDEN_TICKET_SUPPLY = 4_888` tied to `VIP_PROFIT_SHARE_SEATS` so the two cannot drift, a minimum-conversion target of 2,888, and a `qualifiesForVipSeat(markets)` test — three creator markets, **each** ≥ 188,000 volume. Like the seat cap, it must not gate payouts until §3's open questions are answered; settle the volume definition first or the test measures the wrong thing. **2026-11-09:** the founder says a seat is obtained by *purchasing* a Golden Ticket, so if purchase alone confers the seat this test is moot — settle §3's conversion question before writing it. Today the only Golden Ticket UI is a local-state *claim* button (`components/dutch-auction-panel.tsx:76-80`): no purchase, no NFT, no ledger entry. | 0.5d |
| **—** | **Investor surfaces still say Golden Ticket 2,488.** `verify/public/pitch/index.html` (×3: the hot-sheet line, the roadmap chip, *"Be among the first 2,488 Founders…"*) and the Live Dataroom index in `MADdegen/MADGambit-Presentation-Engine` → `collateral/` (×3, same places). Canon is now 4,888 (§3). Change on the founder's word — *"we're going to"* may mean not yet announced. **2026-11-09:** the founder ties the Golden Ticket to the open-beta launch campaign, so the supply on these surfaces is launch-facing — confirm 4,888 is announced before changing. | 0.25h |
| **—** | **Refresh two imported sheets' fee line.** `docs/GOSSIP_COP_Product_Sheet_Technical_Spec.docx` (v1.2) and `docs/PERPETUAL_EPIPHANIES_Product_Sheet_Technical_Spec.docx` (v1.1), added 2026-10-23 from the founder's Drive, predate the creator ruling: they show the creator share as a flat 40% and the community 28.8% without "of platform net". Uploaded verbatim; correct on their next revision (`scripts/build-perp-sheets.py` is the house-format generator). | 0.5h |
| **—** | **Retire the 60% Shield rung — needs founder confirmation first.** Canon (§3, 2026-10-23) caps the Shield at 40%; the engine still pays 60% via `SHIELD_RECOVERY_WHALE_PCT`, `calculateShieldPayoutFull`'s whale branch, `shieldRecovery(loss, vip=true)` and `WHALE_SHIELD_ELIGIBILITY` (`verify/lib/gambit-game-math.ts`). Removal lowers payouts for whale-eligible holders, so confirm before changing code; the canon-lock test pinning `SHIELD_RECOVERY_WHALE_PCT` 0.60 changes with it. | 1–2h |
| **—** | **Paseome to a tradeable book.** `lib/paseome.ts` + `GET /api/v1/paseome/frontier` ship real maths on demo data. Missing: tree persistence (`sql/00xx_paseome.sql`), the branch-refund ledger, artefact-gated branch authorship, and the Foresight oracle path. Sheet: `docs/product-sheets/PASEOME.md`. **3D view shipped (#179 + desk, 2026-11-04). Graph side of the depth contract — proposed, not built:** `GET /api/v1/paseome/frontier?node=<id>` returns the frontier hanging off that node, plus `parentId` and `path` (ids from the root); the graph would fetch a node's frontier when it is tapped and draw those branches one hop further out. Until a route sends real child nodes the graph draws none — the existing two-hop figure is a *price*, not a node, and drawing nodes for it would be invention. `parseFrontier` ignores unknown fields, so adding them breaks nothing. **Open founder questions (carried from the 2026-10-23 Paseome close-out, 2026-11-09):** artefact-gate timing; what roots a Hindsight tree. | 3–5d |
| **—** | Carried from the repo: THE WIRE demo-row · raw-hex design-token scrub (~82 values, 5 panels) · 4 dead components · slot-auction clearing is manual — nothing creates `slot_auctions` rows or schedules the clear. **Since PR #207 a missed clear no longer strands deposits:** a plain `clear` settles the OLDEST closed-and-uncleared auction (the route used to clear `vintageAt(now) + 1`, which names the *next* auction once the Turning rolls over, so a missed tail could never be reached again — and since #200 its deposits are real debits); `{ "vintage": N }` clears a named one; commit takes the auction row `FOR SHARE` and refuses a cleared auction; the refund-proof ledger lookup is owner-scoped. The lock and SQL behaviour has not run against a real database — watch the first clear. | — |

### Workstream TD — tech-debt register (scored 2026-11-03)

Scanned 2026-11-03 across the repo (`main` at `d19b6cc`), Supabase `MADGambit-MMP` and Vercel `mad-mpp-2-23`. Each item is scored on Impact, Risk and Effort (1–5), with **Score = (I + R) × (6 − E)**. Effort scale: 1 ≈ under an hour, 2 ≈ half a day, 3 ≈ 1–2 days, 4 ≈ 3–5 days. *Founder* marks steps no agent can take.

| # | Debt (type) | I | R | E | Score | Fix · who |
|---|---|---|---|---|---|---|
| ~~TD1~~ | **The default branch is `The-MDC`, 177 commits behind `main`** (infra). Dependabot and code scanning read it, so their alerts describe old code: 12 of 15 Dependabot alerts are `axios`, which `main` does not contain, and the four "missing workflow permissions" alerts are already fixed on `main`. Dependabot also merges its PRs into it: **#180–#185** (framer-motion 14, vitest 5, lucide-react 1.x and its type-check fix, an 18-package minor group, dependency-review v5) sit there and never reached `main`. | 4 | 4 | 1 | **40** | **Done 2026-11-09:** the default branch is `main`, and #180–#185 reached `main` through #195. |
| TD2 | **Hobby plan under a commercial beta** (infra). Hobby forbids commercial use, allows only daily crons and was recorded as unable to Git-connect an org repo. *Corrected 2026-11-09:* the project is Git-linked to `The-MDC/MAD-MPP-2.23` (production branch `main`) and PR previews build, but that day's merges to `main` created no production deployment ‹verify why›, so production is still deployed by hand: by Git source, which promotes itself (§7). | 3 | 4 | 1 | **35** | *Founder decision:* Pro ($20/month) removes all three. |
| TD3 | **Production still on Neon; the Supabase switch is half done** (infra). That leaves two databases to keep in step, 16 Neon integration vars, and legacy multi-database code reading `NEO_DATABASE_URL` / `NEON_SKY_PARK_DATABASE_URL`. | 4 | 4 | 2 | **32** | *Founder:* the §4 Supabase steps. *Agent, after:* delete the legacy readers and list the vars to remove. |
| TD4 | **Shipped features run dark in production** (config). `ADMIN_*`, `RESEND_API_KEY` / `REPORT_*` and `NIM_API_KEY` are unset, so the admin suite, the weekly report mail and the LLM concierge run disabled or in fallback. | 4 | 2 | 1 | **30** | *Founder:* run `set-vercel-env.js` (§4). *Still unset on 2026-11-09:* the permission check refuses agents (Secret-Store Writes), so this is the founder's step; then redeploy (§7). |
| TD5 | **CI gates that pass without checking** (infra/test). Lint is `continue-on-error` (0 errors, 187 warnings across 140 files), `main` has no branch protection or required checks, and the `deploy` job skips without `VERCEL_TOKEN`. | 3 | 4 | 2 | **28** | *Founder:* add the token; protect `main`, requiring Verify and Unit tests but **never** `Vercel`. *Agent:* work the lint backlog down, then make it blocking (the "Promote Lint…" row above). |
| TD6 | **RSS entity double-decode** (code/security). `lib/rss-feeds.ts:145` decodes `&amp;` before `&lt;`, so `&amp;lt;` becomes a live `<` (code scanning `js/double-escaping`). `lib/article-ingest.ts` carries the same alert ‹verify›. | 2 | 3 | 1 | **25** | *Agent:* decode `&amp;` last, plus a test. |
| TD7 | **No error monitoring or retained logs** (infra). Hobby keeps runtime logs only briefly, Speed Insights is off, and the Vercel connector cannot read this project's runtime-error clusters (403). An incident leaves no trail. | 3 | 3 | 2 | **24** | Enable Speed Insights (free tier); add an error tracker with a free tier, or take Pro's log retention (TD2). |
| ~~TD18~~ | **Resolved 2026-11-09.** ~~Work and upkeep still in the storage repo.~~ Its unique work was folded into this repo (`site/`, `datahouse/`, `tools/card-art/`, `verify/lib/site-fee-calc.test.ts`, Workstreams D and E) and the repo was retired. Its open Dependabot bumps (setup-node 7, upload-artifact 7, slither-action 0.4.2, trufflehog 3.99.7, dotenv 18) were not carried over: this repo's Dependabot raises its own once the default branch is `main` (TD1). | — | — | — | — | Done. |
| TD8 | **Tests cover `lib/` only** (test). 55 test files, all under `lib/`; 136 route handlers, 119 components and 18 pages have no direct tests and there is no e2e. | 3 | 4 | 3 | **21** | *Agent:* route-handler tests for the money and auth routes first (`bets`, `swap`, `beta/*`, `admin/*`), then a smoke e2e on `/beta`. |
| TD9 | **Integration vars nothing reads** (infra/security). LaunchDarkly ×4, Upstash KV/Redis ×5, `EXPERIMENTATION_CONFIG` and `VITE_NEON_AUTH_URL` (a Vite prefix in a Next.js app) have no package and no code reader: live secrets with no purpose. | 1 | 3 | 1 | **20** | *Founder:* remove those integrations in Vercel, or say what they were for. |
| TD10 | **Vendored `contracts/lib`** (dependency). 1,064 copied files and no submodules, so they have no update path; three code-scanning alerts sit in OpenZeppelin's `fv/run.js`. | 2 | 3 | 2 | **20** | *Agent:* move to `forge install` submodules or soldeer, and exclude `contracts/lib` from scanning. |
| TD11 | **Old `madgambit` team leftovers** (infra). The red `Vercel` check on every PR comes from them; see the free-tier row in §4. Its `mad-mpp-2-23` copy holds no code `main` lacks: its last builds, `a6c80d6` and `2bde55b`, are both ancestors of `main`. | 2 | 2 | 1 | **20** | *Founder:* delete the four projects in team `madgambit`, plus the seven stale GitHub environments. |
| TD12 | **Repo hygiene** (docs/architecture). 98 handoff and plan files in `.agents/` and planning docs in `PROJECTS/` sit beside MASTER, against CLAUDE.md's one-document rule. Root-level `app/`, `lib/`, `backend-node/`, `next.config.mjs` and `vercel.json` sit outside Vercel's `verify/` root, so they deploy nothing and mislead. | 2 | 2 | 2 | **16** | *Agent:* fold anything live into MASTER, then remove the rest in a reviewed PR. |
| TD13 | **Zero foreign keys across 68 tables** (data). For example `bets`→`markets`, `perp_positions`→`perp_markets`, `slot_bids`→`slot_auctions`. Orphans are possible. | 2 | 3 | 3 | **15** | *Agent, once Supabase is live:* add each key `NOT VALID`, clean any orphans, then `VALIDATE`. |
| TD14 | **The TS 6 lint shim** (dependency). `typescript-eslint` 8 refuses TypeScript 7, hence `scripts/eslint-ts6-shim.cjs` and the `typescript6` alias. | 1 | 2 | 1 | **15** | *Agent:* drop both once `typescript-eslint` supports TS 7. |
| TD15 | **Oversized modules** (code). `components/conviction-charts.tsx` 1,965 lines, `lib/gambit-game-math.ts` 1,552, `components/perp-dials.tsx` 1,285, `lib/perp-store.ts` 1,128. | 2 | 2 | 3 | **12** | Split when next touched; no standalone sprint. |
| TD16 | **137 of 151 indexes never used** (data). Not debt yet: Supabase has no traffic, and 56 of 68 tables are empty. | 1 | 1 | 1 | **10** | Reassess after 30 days of live Supabase traffic. |
| TD17 | **Client-side randomness** (code). The PvP battle (`context/game-context.tsx:375`, local MMR only) and `attemptEvolution`'s `vrfResult` (`lib/gambit-game-math.ts:738`, the non-authoritative simulate mode of `/cards/evolve`) use `Math.random()`. Neither moves a balance today. | 2 | 2 | 4 | **8** | Row 3 above (VRF) is the fix; keep both paths off any balance until then. |

**Phasing, alongside feature work.**
- **Phase 1:** about an hour of founder clicks: TD1 default branch, TD3 and TD4 env/database, TD9, TD11, and the TD2 decision.
- **Phase 2:** 2–3 agent days. Port #180–#185, TD6, the TD5 backlog start, TD10, TD12, TD18, and TD3's legacy-code removal.
- **Phase 3:** ongoing, about 20% of each sprint. TD8 money/auth route tests, TD13 once Supabase is live, TD7, TD15, TD14, TD16, and TD17 via row 3.

### Workstream D — full-stack audit, then madgambit.io (added 2026-11-01)

*Folded from the retired private repo on 2026-11-09. The findings below are dated 2026-11-01/02; where PART I has a newer founder answer (the token sale, the supply), PART I wins.*

Founder brief, 2026-11-01: audit every loop in the product back to front, solve what the audit
finds, then build the investor-grade public site for **www.madgambit.io** from the infographic,
conviction deck, executive brief, maths engine and data-room index, tying in the MDC, MADDAO and
the MADdegens. **Each row is one sprint.** A sprint is done when `tsc`, lint, `vitest` and
`next build` are green, a PR is open against `main`, every number it touches traces to code
(authority order: code → published data room → founder canon), and the **D-findings** list below
is updated. Nothing is merged on a sprint's own say-so. Sprints D1–D8 are sequential (they share
files); W1–W5 are independent of D and can run beside it.

| # | Sprint | Scope (files are starting points, not limits) | Exit criteria |
|---|---|---|---|
| **D0** | **Baseline and truth** | Install, then record `tsc` / lint / `vitest` / `next build` on `main`. Settle the canonical market taxonomy (see D-findings 3). Cross-check every on-chain claim against the chain. Build the findings register. | Baseline numbers in the PR; taxonomy decision asked of the founder; D-findings reconciled. |
| **D1** | **Prediction-market loops** | The six formats — Binary, PvP, Multiple choice, Over/Under, Progression, Chaos — through create → position → DL-LMSR price → resolve → payout → fee split, once per format. Open markets vs conviction markets vs perpetual families (`lib/lmsr-book.ts`, `market-book.ts`, `open-markets.ts`, `market-classifier.ts`, `perp-family-markets.ts`, `app/api/v1/markets/**`, `perps/**`, `bets`). | One test per format that walks the whole loop; every format reachable in the UI or explicitly labelled planned; `splitFee` conserves the fee to the cent on every path. |
| **D2** | **Dopamine engines, behavioural design, QOL** | `lib/joy-engineering.ts` (§10), `joy/state`, `dopamine/metrics`, streaks, chaos meter, ladder, the equalizer and carousel. Audit variable-reward schedules, near-miss and loss-chasing surfaces against the exposure caps the brief promises (σ ceiling 0.68, half-Kelly, opt-in Shield). Add the missing guard rails (session reminder, cool-down, no reward on a loss). Accessibility: 3 `focus-visible` vs 92 `aria-` (PART 0 §5 row 2). | Written reward-schedule table per engine; each has a cap or is removed; focus rings and reduced-motion on every interactive control; demo data never shown as live (em dash, never a zero). |
| **D3** | **Card game and tournaments** | 992-card closed taxonomy, rarity table, Dutch-decay pack price, wear / Affliction / Golden Aura, `open-pack` fairness, `tournament/match`, PvP duels, the Arena. Foundry coverage for `MADCard1155` / `MADCard721` (zero today). | Deck size, rarity weights and pack price pinned by tests; no client-supplied value reaches an RNG or a balance; Foundry suite exists and runs in CI. |
| **D4** | **Ingest — RSS, scraper, GDELT, one-liner headline maker** | `lib/rss-feeds.ts`, `article-ingest.ts`, `scandal-scraper.ts`, `gdelt*.ts`, `satire-headline.ts`, `local-satire.ts`, `app/api/v1/{feeds,ingest,gdelt,news,satire}/**`. SSRF allow-list, timeouts, dedupe, rate limits, stale-feed labelling, headline length and quality tests, the de-identification rule (Z-Liar prices a claim, never a speaker), GDELT commercial licence. | Every outbound fetch is allow-listed and bounded; a headline is never longer than the card holds; a feed outage degrades to a labelled cache, not a blank. |
| **D5** | **Market creation, personal market, Market+** | `markets/proposals`, the harm-policy validator, creator earnings, the personal market, Market+ (`app/swap`, `markets/[id]/swap`, `relay/execute`) and the cross-chain claims (Arbitrum One / Nova, Base, HyperEVM). Market+ and P2P escrow are **planned** in the brief: label them so wherever they show. | Anything unbuilt says "planned"; creation validates server-side; no swap path moves funds without an on-chain or ledger-backed record. |
| **D6** | **Social profile, standing, creator profiles, progression** | `mpp/profiles`, `app/profile`, clout / standing, the creator ladder (28.8% → 40%, 60% VIP capped at 4,888 seats), minor-creator progression, Golden Ticket. The on-chain ladder gap (`MADMarketFactory` pays a flat 40%). | Ladder rung is computed in one place; progression has a visible next step at every level; the flat-40% contract gap is closed or documented as open. |
| **D7** | **Backend, data, security** | Auth (`auth/nonce|verify|session`), `bot-guard`, CSP `script-src` Report-Only → enforced, route guards, rate limits, cron rollup, secrets handling, migrations, the Neon → Supabase move (D-findings 4), Slither / Dependency Review to blocking. | One auth path; every mutating route guarded and tested; CSP enforced with a clean report log; migration plan written and the first table moved. |
| **D8** | **UI / UX consolidation** | The phone-frame hub (`/preview`, which absorbed `/mpp2.23`) end to end: first-run, empty, error and loading states, navigation depth, copy, performance (LCP / CLS before and after, `next/font`, `next/dynamic`, images). | Before/after LCP and CLS recorded; no dead-end screen; every action has a visible result. |
| **W1** | **Site: content and fact ledger** | Pull claims from the Drive brief / deck / maths engine / data-room index and the MADdegens sources into `site/content.json`. Every claim carries a state (Implemented · Demonstrated · Planned) and a source; claims that fail the cross-check are left out. | Ledger has no unsourced claim; the 15,000 is described as a waitlist wherever it appears. |
| **W2** | **Site: design system and shell** | Static site in `site/` (HTML, CSS, a little JS; no build step), brand tokens from `verify/lib/gambit-design-tokens.ts`, MAD Gambit marks from `MADdegen/MADGambit-Presentation-Engine`, MDC / MADdegens imagery from the MADdegens sources. | Brand-dark theme with a light variant, 320 px to 1440 px, no horizontal scroll, keyboard and reduced-motion safe. |
| **W3** | **Site: interactive sections** | Engine pipeline (signal → classify → conviction → volatility → price → protect), the six formats, a live fee-split calculator driven by the canon constants, the $MADx allocation chart, the eight-stage road map, the IP register with its honest states. | Calculator output equals `splitFee` for the same input (test in W5). |
| **W4** | **Site: ecosystem and data room** | MAD Gambit ↔ MDC ↔ MADDAO ↔ MADdegens pages, team, partners, data-room index, contact; every external link checked. | No dead link; no figure that is not in the ledger. |
| **W5** | **Site: verify and ship** | Accessibility and performance audit, number-vs-code test, then deploy as its own Vercel project (root `site/`). `madgambit.io` currently CNAMEs to GitHub Pages from `MADdegen/MADGambit-Presentation-Engine`; cut over only on the founder's word. | Lighthouse and axe results recorded; DNS change is a founder step, written down. |

### Workstream E — the four private prototype repos, absorbed (2026-11-02)

`MADdegen/MAD-Card-Art-Generator`, `MAD-Scandal-Corpus`, `MAD-AI-Agent-Stack` and `MAD-Smart-Wallet-Stack` were each a handful of files, none imported by the app. Judged against what the platform already has. Full mirrors were kept offline before any repo was deleted.

| Prototype | Has a peer in the app? | What was done or queued |
|---|---|---|
| **Card Art Generator** (FLUX + Pixar LoRA) | **No.** The app ships card art but cannot make it. | **Brought in** as `tools/card-art/`, rebuilt on the 8 canonical on-chain factions (the prototype used a different list: Hollywood, Political, Tech…), archetypes only (named or recognisable people are refused in code), a sidecar JSON per image, rarity frames from `RARITY_TABLE`. Needs a GPU; nothing in `verify/` imports it. |
| **Smart Wallet Stack** (Privy + Alchemy AA) | **No.** The app signs in with SIWE and a relay only. | **Queued, not built:** gasless onboarding (email or social login, an embedded smart account, sponsored gas) is the missing Web2-smooth leg of the pitch. The prototype is links plus a 30-line gas policy aimed at Arbitrum Nova with no contract addresses. It needs Privy and Alchemy accounts, and a decision on Nova vs One, before anything is built. |
| **AI Agent Stack** (CrewAI + DeepSeek-R1 + Ollama) | **Mostly.** `api/v1/agents/{scraper,trader}`, the classifier and `markets/proposals` cover the ground. | **Folded in:** its `MarketProposal` shape (`suggested_card_name`, `virality_score`, `source_urls`) informs the market-suggestion feature. The reasoning model is now NVIDIA NIM, not DeepSeek on a local Ollama. |
| **Scandal Corpus** (GDELT + GossipCop + GraphRAG) | **Yes.** `lib/gdelt*.ts`, `scandal-scraper.ts`, VADER sentiment and the Paseome graph route. Its scripts are 70-byte stubs. | **Nothing to bring.** One idea kept: the 22k-article GossipCop set as historical base rates for Bayesian priors. |

**Faction names drift.** The prototypes' factions do not match `FACTION_CANONICAL_IDS` (Disruptors, Classics & Influencers, The Villains, Pop Icons, The Memes, Screen Gods, The Athletes, Politicos). Canon wins; `tools/card-art/faction_prompts.json` is keyed by the canonical ids.

**Card art — what is left (2026-11-20; the founder: "the card art generator must be coded into the codebase").** It is in as an offline tool, not as app code: `tools/card-art/` holds `generate_card.py` (4,990 bytes) and `faction_prompts.json` (2,928 bytes), added by #209 on 2026-11-10. Nothing in `verify/` imports it, no workflow runs it, and it has no `requirements.txt`, README, `output/.gitignore` or tests; its output never reaches `verify/public/cards/` (25 of 152 cards committed, `CARD_ART_COUNT = 25`). The prototype (`MADdegen/MAD-Card-Art-Generator-67c18758-6f452a09`, private, 5 files, last pushed 2026-03-22) had the requirements file, the README and the `.gitignore`; they were not carried. The steps CA1 to CA5 and the one founder decision (offline tool or in-app job; PART 0 §3) are in `docs/THREAD_CLOSEOUT.md` §3.3 A. Do not port the prototype's "celebrity or figure identified" step: archetypes only is canon, and the script enforces it.

**Card art, 2026-12-01: CA1, CA2 and CA4 built** on branch `claude/card-art-ca1-ca4` (commit `e797322`): `requirements.txt` (the prototype's floors plus `peft`, `sentencepiece`, `protobuf`), a README, `output/` ignored and `--out` pinned under the tool, ten standard-library tests (archetype rule; factions equal `FACTION_CANONICAL_IDS`; frames follow `RARITY_ORDER`; a control with the refusal removed fails three of them), and `.github/workflows/card-art.yml`, which fails unless at least ten tests ran. CI green on push. CA3 and CA5 remain.

**D-findings — verified 2026-11-01 (update as sprints close; do not let this grow into a changelog)**

1. **$MADx address.** The Drive brief (*MAD-Gambit-Infographic-Exec-Brief-& IP-Hotheet.pdf*) prints
   `0x8972370e1caAA3624F37D7e87C28010890001511` as the Arbitrum One contract. Blockscout
   (chain 42161, 2026-11-01) says that address is **not a contract** (`is_contract: false`, no logs,
   no tokens) and its mixed-case checksum does not match. The repo's
   `0x6972370e1caAA3624F37D7e87C28e1089D00151f` (`verify/lib/contracts.ts`) **is** a verified
   contract on Arbitrum One, created by `0x49755F66C877040f8EF7F307263F74C352830149`. Read directly
   (`eth_call`, 2026-11-01): `name()` = **MADDEX**, `symbol()` = **MADx**, `totalSupply()` = **0** —
   deployed and verified, nothing minted yet. (Blockscout's own index lists the Solidity contract name
   as `MyToken` and carries no token metadata.) The brief's string reads as a transcription of the
   repo's with characters changed. The deck's "cannot be claimed" blocker of 4 Sep 2026 is about a
   *third* address (`0xB61AE772…Fd18`, "Serpentine Orkain" ORKx), which PR #154 had already found is
   not $MADx. **The site shows the repo address as a deployed, verified contract with the fair launch
   not yet started; the Drive brief needs correcting.** Still ‹verify›: the brief's "created about 281
   days ago" and "held by Crystex until the campaign begins".
2. **Supply.** `PLATFORM.MADX_FIXED_SUPPLY = 888,888,888` (design cap) vs `MADX.maxSupplyCap =
   224,573,096` (owner-modifiable cap read from chain). Already in PART 0 §3; the site says
   "888,888,888 design supply" and does not claim a one-time fixed mint.
3. **Market taxonomy is stated four ways — settled 2026-11-18: the classifier has eight types, six of them continuous (Engine Room §13 item 09).** Deck: *five market types, four perpetual families.*
   Infographic: *six formats* (Binary, PvP, Multiple choice, Over/Under, Progression, Chaos) and
   *3 perps families live.* IP sheet: *5 market types / 4 perpetual families.* Code
   (`OMPerp` in `lib/open-markets.ts`): *six* perpetual families (scandal, zliar, gossip, epiphany,
   faces, zeitgeist). Executive brief: five products in the family plus Five Faces and Zeitgeist as
   direction. **Founder to name one canonical list; D0 blocks on it.** Until then the site uses the
   executive brief's wording.
4. **Hosting contradiction.** `CLAUDE.md` and PART VIII say *stay on Vercel + Neon (decided
   2026-08-18).* The founder's current direction is Supabase as the target with Neon migrated into
   it. `CLAUDE.md` is stale on this; fix it when D7 starts.
5. **Voting-power cap.** Deck and brief say stake "capped 24×"; code is `VOTE_POWER_CAP: 240`
   (`min(√stake, 240)`), and the code comment already says "not 24×". Code wins; the site omits it.
6. **"Net" is undefined** (the brief's own highest-priority open item), so no creator-dollar
   figure appears on the site. The brief also flags $65.0M of the Year-3 model as unattributed:
   the site carries no Year-3 revenue number.
7. **Chains.** The brief lists Arbitrum One (governance anchor), Arbitrum Nova (liquidity, vaults),
   Ethereum L1, Base L2 and HyperEVM as phased surfaces; `MADGambit-Presentation-Engine/README.md`
   says "Arbitrum Nova/One". Only Arbitrum One is on-chain today (finding 1). The site names the
   others as planned.
8. **Third-party market statistics** in the brief (category volume, incumbent valuations, World Cup
   week) are not re-verified here and are left off the site until they are sourced.
9. **The six formats are mostly design, not code.** The infographic lists six prediction formats
   (Binary, PvP, Multiple choice, Over/Under, Progression, Chaos). In code: `MARKET_TYPES` has
   eight entries (progression, saga, zliar, perp, gossipcop, faces, zeitgeist, epiphany) and the
   book venue is only `"binary" | "perp"` (`lib/market-book.ts`). A search for over/under and
   multiple-choice finds nothing outside the LMSR maths, which is n-outcome capable. "PvP" exists as
   Cull Arena combat and "chaos" as card fusion, not as market formats. So **two of the six are in
   the engine (Binary, Progression); four are design.** The site labels each format with that state.
   D1 decides, per format, build it or relabel the infographic.
10. **Two older sources carry superseded numbers — do not lift from them.** `MADdegen/The-MADDEGENS`
   README ("MAD UpShot": 5% fee on payouts, 1B supply split 35/20/20/25, a $167.7B TAM, "zero
   direct competitors", a four-person team) and the Sep 2025 *MDC & MADDAO Whitepaper* (1B
   ERC-1155 on Base, $37.4M treasury projection, $300B TAM). Canon is 1.88% / 888,888,888 /
   45-15-15-15-10 and the brief calls the $167B figure uncited. The site takes only identity and
   ethos copy from the MADdegens sources.
11. **Name to confirm:** a team member's name in the brief differs from the linked profile. The site shows
   the name as printed in the brief until the founder confirms.
12. **madgambit.io does not serve the data room today.** On 2026-11-01 `https://madgambit.io` redirects
- **Vercel blocks unsigned commits — found 2026-11-10.** A PR head pushed with a plain local `git push` shows `Vercel – mad-mpp-2-23: Deployment was blocked` (earlier: "Account is blocked.") and `Vercel Deployments – MAD-MPP: 1 required project failed to deploy`; a head that is GitHub-signed (committer `GitHub`, `commit.verification.verified: true`) deploys normally ("Deployment has completed"). Checked on seven heads: the four signed ones passed, the three unsigned ones were blocked, and re-signing the same content flipped #208 and #210 to green. It is the signature, not the code or the account balance. **Fix without a force-push:** put a signed commit on top through the API — GraphQL `createCommitOnBranch` (`branch`, `expectedHeadOid`, `fileChanges`; an empty `additions`/`deletions` pair is accepted) — then confirm with `gh api repos/The-MDC/MAD-MPP-2.23/commits/<sha> -q .commit.verification.verified` and the commit's `/status`. For new work, commit through `createCommitOnBranch` from the start instead of `git commit && git push`. Side effect to know about: every PR preview now builds, and until Preview is switched (§4) each one reads Production's Neon database.
   to an Unstoppable Domains listing page, and `the-mdc.github.io/MADHATs-Gambit-Presentation/index.html`
   (the URL the deck and README give for the investor presentation) returns 404, although
   `MADdegen/MADGambit-Presentation-Engine` still carries `CNAME: madgambit.io`. W5 therefore needs a
   DNS change at the registrar, which is a founder step; the new site does not link the dead URL.
13. **App accessibility, /preview at 375 px (axe, 2026-11-02).** Fixed in this branch: the Floor tab pointed
   `aria-controls` at a panel that only exists on the other six tabs; three unlabelled range sliders
   (`zliar-meter.tsx`, `logic-lab.tsx`); the shared `Carousel` could not be reached by keyboard. Colour contrast: **44 → 1 → 0** after the red was split by job in
   `app/brand-palette.css` (text #ff4a50, fills #d01f24; brand #f5242a kept for borders, glows, charts) and the Kaito
   feed counter was brightened. Still open: 53 controls under 24 px and 375 of 499 under 44 px; one inline-styled rail
   still unfocusable; one heading-order skip.
14. **Brand symbols are a registry now.** `verify/lib/brand-symbols.ts` maps the ten MAD Gambit symbols to the
   seven platform rooms, the market classes, the perpetual families and the User → Minor Creator → CR8TR → VIP →
   Creator VIP tiers (tiers derive from `CREATOR_LADDER`; pinned by `brand-symbols.test.ts`). The mapping is a
   proposal for founder sign-off. Catalogue and held-back art: `site/ASSET_CATALOGUE.md`.

### Workstream C — converge the two clients (added 2026-08-18)

`master-maths/` is **not a dead artifact**; it is the second client of this product. See §7 and
Part I 2026-06 for the evidence. Ordered by dependency:

| # | Item | Notes |
|---|---|---|
| **C5** | **A Gradle job in CI.** `master-maths/` is built by **no workflow** — the path filters in `ci.yml` / `foundry.yml` don't match it, so the Kotlin can stop compiling with nothing going red. Same class of gap that left `contracts/script/**` unverified until it was found by accident. **Do this first: it is the cheapest, and it is what makes C1–C4 verifiable.** |
| **C1** | **One token source.** Generate `master-maths/…/ui/theme/Color.kt` and `verify/lib/gambit-design-tokens.ts` from a single file. The palettes are identical *by coincidence* today; this makes them identical *by construction*. Blocks nothing, unblocks every later visual change. Folds naturally into the raw-hex scrub already queued above. |
| **C2** | **`MadGambitApiService.kt`.** A third service beside `GeminiApiService.kt` and `RssFeedFetcher.kt`, hitting `/api/v1/{faces,zeitgeist,epiphany,perps,markets,registrar}`. Depends on nothing. This is the whole of "build the backend for the Android app" — the backend exists, the app has never been pointed at it. |
| **C3** | **Reconcile the two maths.** `GambitMath.kt` and `gambit-game-math.ts` share lineage but have drifted — the web side has since gained CGARCH/EGARCH the Kotlin lacks. Decide canonical per function against Part VI; the web side is better tested (canon-lock suite). ⚠️ Do not silently resolve — this is a Part VI §13-class decision. |
| **C4** | **Phone-frame theme on the web hub**, plus the genuinely-new backend behind it: KAITO feed, NYSE price panel, O-V Deck release registry, skin/laser selector. Everything else in that design — MULTIPLIER, MIN THRESHOLD, SHIELD APY, Δ-LIMIT — is **already computed** by existing maths. Check whether `The-MDC/mad-gambit-ui` simply *is* this UI before building it (blocked, Part 0 §4/§6). |

**Sequencing constraint:** VRF makes pack-opening asynchronous (request → 3+ confirmations →
callback). Shipping it onto today's synchronous UI replaces an instant pack-open with an
unexplained freeze. **Phases 1–2 are prerequisites for Phase 3, not parallel work.**

### Workstream CF — carried from the 2026-10-23 close-outs (added 2026-11-09)

Open items that existed **only** in the two thread close-outs, folded in so the close-out can be overwritten without losing them. The old `#26`–`#42` labels were that session's task-list ids, not GitHub numbers (GitHub PR #40 is an unrelated satire-ingest PR). File and line references were re-found on `main` @ `5c5c41e`.

| # | Item | Notes |
|---|---|---|
| **CF1** | **Distribute the swap fee.** | Founder chose **"conserve now, distribute later"**: credit the gross swap fee to one treasury account, record the computed creator/community/protocol split as metadata, decide no waterfall. **Not started.** Needs a migration extending the `madx_ledger` `kind` CHECK (`sql/0008_madx_web2.sql:22`, currently `'welcome','buy','transfer_in','transfer_out','stake','unstake','claim','spend','refund'`; no later migration touches it) plus a treasury owner id. T1 phase 1 already does the equivalent for perp conviction fees — split computed and recorded in the ledger note, never distributed — so keep the two consistent. |
| ~~**CF2**~~ | **Canon drift — two supply numbers disagree.** | ✅ **DONE 2026-11-09 — PR #203** (the founder's "just document" choice; `MADX_BETA.cap` is **not** raised). `lib/gambit-game-math.ts`, `lib/madx-web2.ts` and `lib/contracts.ts` now each name the other number and say what the two mean: **888,888,888 is the total supply; 224,573,096 is the mint cap** the beta ledger enforces and the deployed contract carries. The **270 million** sale (founder, 2026-11-09) sits above that cap, which stays unresolved (§3, `$MADx` supply). **Superseded in presentation 2026-11-18 (founder):** 888.8M is shown as Total Supply and 224.6M as Sale Supply on every surface; the cap is not raised. `lib/madx-supply-canon.test.ts` pins both numbers, ties the cap to `lib/contracts.ts` and asserts each site names the other — when the cap is raised, pin the new number there. The `calculateConviction` shadowing (`lib/mpp-math.ts`, a 4-argument saturating curve, against `lib/gambit-game-math.ts`, the 6-argument Cobb-Douglas) is recorded at both definitions and pinned, **not renamed** — that is a Part VI call. Original row: `MADX_FIXED_SUPPLY` = 888_888_888 (`lib/gambit-game-math.ts:24`) against `MADX_BETA.cap` = 224_573_096 (`lib/madx-web2.ts:21`, the one the ledger enforces); comment each site naming the other and add a test asserting the cap. |
| **CF3** | **Settle-escalation siblings.** | The complaint route is fixed and merged (#143). Remaining self-attested or body-supplied authority: `zeitgeist/succession` (the `persist` branch, `:99`), `zeitgeist/auction`, `shield/opt-in` (whale eligibility read from the request body, now `:66-70` — it was `:57-62` before T1 phase 2a edited the route), `tournament/match:39-44` (the combatant, `tier` and `rank` all come from the request body), `markets/route.ts:76-79` (body-supplied `creatorWallet`). ‹verify› — succession and auction were not re-read in detail on 2026-11-09. |
| ~~**CF4**~~ | **Card collection display.** | ✅ **DONE 2026-11-09 — PR #215.** `lib/card-view.ts` maps `CardRow → NftCard` (stored facts kept; canon clout/APY from the rarity tier; `volatility`/`odds`/`edgeMultiplier` have no ledger column, so they are display-only values seeded by the card uid) and the game context reads the signed-in wallet's collection. Ledger cards carry `ownerWallet`, are **never persisted to localStorage**, and are dropped when the signed-in wallet changes — the first draft leaked wallet A's cards to wallet B on a shared browser. Rarity/faction lookups use own-property checks (`in` is true for `constructor`/`__proto__`). Not looked at in a browser. Original row: Map `CardRow` → `NftCard` so owned cards render (`app/api/v1/cards/collection/[wallet]/route.ts` returns `CardRow`s from `lib/cards.ts`; `components/nft-card.tsx` renders them). |
| **CF5** | **`logic-lab` and `sentiment-equalizer` wiring.** | 🟡 **Half done 2026-11-09 — PR #215.** **`logic-lab`: done** — its "Platform Integrity Checker" played fifteen hard-coded lines ending "ALL SYSTEMS GREEN" (one claimed the supply was "immutable", false; one "verified" a prize split that sums to 9,200 bps, not 10,000); `lib/integrity-checks.ts` now runs eleven real checks against the server's own pure functions and the UI's "All Clear" comes from the results. **`sentiment-equalizer`: NOT wired, and deliberately not invented** — `/api/satire-engine` returns one roast, not a 14-value vector, so wiring it means deciding what the 14 bars are (headline heat? a histogram? per category?) — a product call. It is already driven by live data through `zliar-meter`'s `amplitude={reading.score / 100}`. Original row: Z-Liar is done; these two still render local tables. Confirmed 2026-11-09: `components/logic-lab.tsx` makes no API call, and `components/sentiment-equalizer.tsx` only mentions `/api/satire-engine` in a comment ("when ready"). |
| ~~**CF6**~~ | **Prompt-injection hardening on `POST /api/v1/satire/roast`.** | ✅ **DONE 2026-11-09 — PR #204** (prompt hardened; the live Ollama half is CF11). Original row: `headline` (capped at 400 at the route) and `article` (clipped to 1,800 chars in `lib/local-satire.ts:140`, present since #144) are interpolated verbatim and undelimited into the model prompt (`userPrompt`). The length is bounded; the injection surface is not. Flagged, not built. |
| ~~**CF7**~~ | **Pin the weak determinism tests.** | ✅ **DONE 2026-11-09 — PR #203.** There were **four** such tests, not three — `derivePackNonce`, `computeHeatForPool`, `deriveSeries`, `buildPaseomeGraph` — each now pinned to literal outputs. Mutation-checked: a `derivePackNonce` that mixes in `Date.now()` now fails. Original row: Tests of the form `expect(f(x)).toBe(f(x))` pass for any deterministic function and say nothing about its value. Three were found on 2026-10-23; `derivePackNonce` (`lib/pack-nonce.test.ts:8`) is the one that matters — it is security-relevant, and a clock-dependent implementation could pass it. Pin to known values. |
| ~~**CF8**~~ | **Guard the `$MADx` address like the canon numbers.** | ✅ **DONE 2026-11-09 — PR #203.** `lib/madx-address-pin.test.ts` pins the address across eight files (code, contracts, docs, pitch deck), checks EIP-55 validity via `viem`, and fails if the ORKx address reappears in code or the deck. Mutation-checked. Original row: `gambit-game-math.test.ts` locks every constant by value; the token address (`0x6972370e1caAA3624F37D7e87C28e1089D00151f`, founder-confirmed 2026-10-26) is repeated across `cards/route.ts`, `CARD_CANONICAL_REFERENCE.md`, `DEPLOYED_ADDRESSES.md`, `RECONCILIATION_RUNBOOK.md`, `MADxToken.sol` and `Deploy.s.sol` and asserted nowhere. One test would have caught the ORKx mismatch, and the address has now been changed once. |
| **CF9** | **Stale pack economics in the design decks.** | Mockups say 888 $MADx / 8 cards; the engine says **4.88 $MADx / 5 cards** (`PLATFORM.CARD_PACK_COST/SIZE`, the maths file §1). ‹verify› — the decks now live in `MADdegen/MADGambit-Presentation-Engine` and were not re-checked there. |
| **CF10** | **Six product sheets never written.** | `SCANDAL_VELOCITY`, `Z_LIAR_METER`, `CONVICTION_MARKETS`, `OPEN_MARKETS`, `MAD_SHIELD`, `CREATOR_PROFIT_SHARE`. Three subagents writing them were killed by a session rate limit on 2026-08-28; only `PREDICTION_MARKETS` finished. The founder later said to set sheets aside in favour of code — listed so they are not mistaken for done. Only `PASEOME.md` and `PREDICTION_MARKETS.md` exist in `docs/product-sheets/`. Write them directly, not through subagents. |
| **CF11** | **A live Ollama round-trip has never run.** | **Ran 2026-11-09 on the founder's Windows machine — PR #204 — but did not finish.** `lib/local-satire.live.test.ts` is an opt-in live test (`OLLAMA_LIVE=1 OLLAMA_MODEL=<model>`; skipped in CI). Ollama is reachable and the request/response path works. The only model installed (`openclaw-moe:latest`, 10.5B MoE IQ4_XS, CPU-only) returned `{}` or junk JSON for an ordinary headline under **both** the new and the pre-CF6 prompt (A/B), so it cannot follow the roast contract and the tier degrades to the deterministic writer as designed; the hostile-prompt case therefore passed *vacuously*. **To finish:** pull an instruct-tuned model that emits JSON (e.g. `ollama pull qwen2.5:3b`, ~2 GB — a download the founder should approve) and re-run the command above. Note `ollama list` auto-starts the Ollama server. Original row: No Ollama in the agent container, and Vercel cannot reach a desktop by design (§7: the local-model tier only works where the model sits beside the app). Needs a machine that has both. |


### Workstream G — gate integrity (added 2026-11-09)

Every gate in this repo that has been wrong was green because it **looked at nothing** (§7). `verify/scripts/check-gates.mjs` now finds that class from the files — run by `lib/platform-gates.test.ts` in the Unit tests job and standalone — and each rule is proven to fail on a mirror of the real repo broken one way at a time. Three of its enumerations are ratchets (debt listed with a reason, cannot grow, a stale entry fails). Audit method: measure the gap first, then fix, then pin.

| # | Gate / gap | State |
|---|---|---|
| **G1** | **`schema:verify` checked a hand-written list** — 41 tables and migrations 0001–0014 against 67 tables / 26 migrations, so it printed "verified" for a database missing 0017–0026. | ✅ **DONE — PR #211.** Requirements are derived from `verify/sql/` (`scripts/lib/schema-inventory.mjs`); the comparison is a pure, tested `evaluateSchema`; it refuses to run on an empty inventory. **Consequence:** against production Neon (0001–0014 applied) it will now correctly FAIL until 0015–0026 are applied; the old "41/41" figure in §4 is obsolete — it reports `N/67`. |
| **G2** | **CI tested on vitest 3.x while the app locks 5.x** — `unit-tests.yml` ran `npm install --no-save vitest@^3.2.4` after `npm ci`. | ✅ **DONE — PR #211.** Override removed; `check-gates` fails on any workflow `npm install` over the locked tree (the Vercel CLI global install is the one listed exception) and on CI Node ≠ `engines.node`. |
| **G3** | **Tests were excluded from `tsc`** (`tsconfig.json` excludes `**/*.test.ts`; vitest does not type-check) — a type error in a test passed every gate. | ✅ **DONE — PR #211.** `tsconfig.tests.json`, `npm run type-check:tests`, a CI step; the one existing error (`persona-simplex.test.ts:170`) fixed. `check-gates` fails if tests are excluded and nothing type-checks them. **Note `next build` still ignores tests, correctly.** |
| **G4** | **Workflow path filters / dark code.** | ✅ Enforced (every `paths:` pattern and `git ls-files`/`git grep --` pathspec must match a file; new dark code fails). **Debt, now visible every run:** `master-maths` 116 files (C5); **`contracts/madhat-core` 22 files — `MADxToken.sol`, the token source, is covered by no workflow**; `contracts/evolution`; loose `contracts/*`; root-level `app/` `lib/` `scripts/` `next.config.mjs` (TD12). Closing them is separate work. |
| **G5** | **Steps that cannot fail their job.** | ✅ Enumerated, ratcheted: Lint (TD5), Dependency review, Slither, the agentic-compile lock check. Green on these means "ran". |
| **G6** | **Test hygiene** — orphan test files (never run), self-comparing assertions (CF7), committed `.only`/`.skip`, assertion-free tests. | ✅ **DONE — PR #211.** All zero today; each fails if reintroduced. Markers: `// SELF-COMPARE-OK: why`, `// NO-ASSERT-OK: why`. |
| **G7** | **Route auth is judged per file, not per handler.** A file whose `GET` is guarded satisfies the check for an unguarded `DELETE` added later. | 🟡 **OPEN.** Measured 2026-11-09: **0** current violations (the four mixed files guard through a helper, a delegating `POST`, or `mode: "public"`), so this is preventive. A correct check must follow same-file helper calls or it false-positives; the guard also matches `mode: "session"` on the literal view because blanking literals erases it. |
| **G8** | **Placeholder Guard can scan nothing and pass.** `set -euo pipefail` does not catch a failure inside `done < <(git ls-files …)`, it prints no file count, and "has code tokens" is satisfied by any `;` or `{`. | 🟡 **OPEN.** `check-gates` now fails if its pathspecs match 0 files, which closes the worst case; the heuristic itself is still weak. |
| **G9** | **`migrate.mjs` records applied migrations by filename only** — no checksum. Editing a migration after it was applied is silent drift between the repo and the database. | 🟡 **OPEN.** Needs a `checksum` column (a migration) and a comparison on every run. |
| **G10** | **CI has no database.** `db-smoke.mjs` and `schema-verify.mjs` never run there, so every SQL string in the app — including the auction's `FOR SHARE` / `LIMIT 1 FOR UPDATE` (#200/#207) — executes for the first time in production, and nothing proves the 26 migrations apply to an empty database. | ✅ **DONE — PR #212, merged 2026-11-10** (`Database` workflow: a `pgvector/pgvector:pg16` service running `migrate.mjs` → a no-op re-run → `schema-verify.mjs` → `db-smoke.mjs` → `lib/slot-auction-store.db.test.ts`). **First CI run, green:** all 26 migrations apply to an empty database in order; a second run applies 0; `db-smoke` passes on every core table; the 12 real-Postgres auction tests (concurrent identical commits charged once, concurrent clears settle once, a commit racing a clear ×12 never strands a deposit) pass with real locks. `0026_supabase_lockdown.sql` is written to be safe on plain Postgres (it only touches `anon`/`authenticated` if they exist), so no Supabase roles need faking. The same service would let `lib/*.db.test.ts` exercise the auction's `FOR SHARE` / `FOR UPDATE` paths with real lock semantics, which the in-memory pool cannot. |

### Workstream P — GAFFE-O-MATIC, the MADHAT'r roast pinball, and GamBits (built 2026-12-01)

**Source:** "MAD Gambit pinball and GamBits: complete document" (2026-11-12, three parts: the research handoff, the combined design and earn structure, and the roast pinball), read in full 2026-12-01. The founder: "add the pinball game", then "code with precision the pinball design fully and all of its concept and push to repo". **Branch `claude/pinball-gaffe-o-matic`** (commit `6457ea7`, from `main` `dfab90c`; no PR yet). **Verified by dispatched CI, 2026-12-01:** route guard, `tsc`, test type-check, lint and `next build` green; 52 new tests in four files (102 test files pass); `0030_pinball.sql` applied to an empty Postgres and re-ran as a no-op. Not yet played by a human in a browser. Our own code: nothing is copied from `pinball-schminball` (MIT in its file headers), `pinball-wizard` (ISC in `package.json`) or `Compass-Pinball` (no licence); their art, music and fonts were never used.

**Built.**
- `lib/pinball/engine.ts`: a deterministic engine (fixed 1/120 s tick, 4 substeps; only + − × ÷ and `sqrt`, so a browser and the server replay bit for bit; a test fails on any `Math.sin/cos/exp/log/random`). Rules from the design: 3 balls, charge-to-launch with a minimum charge, Mulligan free retry within 3 s, nudge with a 3-bump / 2 s tilt, N-G-U lanes double the multiplier to x32 and reset each ball, Prediction stars start a 5-ball multiball, Conviction scales in order pay 25,000 × completions (capped ×5 a ball), Affliction cracked hearts are gaffes, the Gaffe Meter and a once-a-game Redemption Round (x2, 10 s ball save), Bot Swarm chaos mode, loops, trick shots, lucky saves, Diamond Hands, an anti-stall kick, a minimum bumper kick and a speed cap. Honest physics: nothing steers the ball or rigs a drain.
- `lib/pinball/tables.ts`: four tables as data. Top-Hat Tavern (tutorial, the MADHAT'r bust), Exit Liquidity Lounge (starter), Rug Pull Alley (R-U-G opens a trapdoor; escape within 8 s for 25,000), The Dark Forest (harder; swarm at x4). Outlanes are VC Bro's drain lanes. The cast is fictional.
- `lib/pinball/roasts.ts`: the design's 46 lines at three heats, plus lines for events it had none for (Mid verdict, chaos, hazard, ball save, all missions, falling into the rug). Tested: 100 characters or fewer, a Mild line for every event, none about a player's money, identity or body.
- `lib/pinball/replay.ts`, `lib/pinball-store.ts`, `POST /api/v1/pinball/runs` and `POST /api/v1/pinball/runs/[id]/finish`: the browser sends its input log, the server replays it and keeps its own score; runs not over, expired (2 h) or finished faster than real time are rejected; idempotent. `sql/0030_pinball.sql`: `pinball_runs` and an append-only `gambits_ledger` (one credit per run, 7-day settle), RLS on, nothing for the API roles. **Not applied to any database.**
- `lib/pinball/earn.ts`: the rescaled earn curve (the rate is now 100,000 GamBits = $10 of $MADx, founder 2026-12-01; see Workstream G$) `min(30,000, round(4,500 · log2(1 + score / 5,000)))`, the 4.5-hour paid clock in a rolling 24 hours, proposed caps L1 350,000 / L2 550,000 / L3 850,000 (your $35 / $55 / $85 at an illustrative $1 per MADx), the level rule, a global budget, rounding down, the 7-day cooling period. Crediting is the GamBits economy's (Workstream G$), **off** until the admin switches earning on.
- `lib/pinball/calibration.ts`: Calibration Arena's Brier scoring (the second earn game), library only. `lib/pinball/daily.ts`: Table of the Day.
- `/pinball` (`components/pinball/pinball-game.tsx`): keyboard and touch, captions in an `aria-live` region, heat setting, no-roast mode, reduce flashing, a session clock and a 45-minute reminder, a verdict card that never shows earnings, personal bests. Linked from the hub (`om-hub.tsx`). Practice when signed out; recorded and server-verified when signed in.
- Tests: engine rules and determinism; replay equality on every table; a forged log does not reproduce; log validation; roasts; earn; calibration; daily table; both routes' auth and validation.

**Not built (in order).** P-1 apply `0030` (with the Supabase cutover, S4) · P-2 skill-banded leagues and the fair-play streaks the L2 and L3 caps need (everyone is L1 today) · P-3 one-account-per-person checks for leagues and referrals (privacy and legal weight; decide before building) · P-4 the trade-in to MADx (through `lib/madx-web2.ts` in one transaction, after P1 and P4) · P-5 the Table of the Day headline step (an editor, one call to `POST /api/v1/satire/roast`, human review when flagged) · P-6 mastery bonuses as `gambits_ledger` 'mastery' rows · P-7 Calibration Arena's questions, resolution and screen · P-8 sound and an optional recorded voice (written rights first) · P-9 a real-device play test of the tuning (bumper kick, flipper length, gravity) and of the drain rate on each table.

**Guardrails (non-negotiable, from the design).** Hours are fine, compulsion is not: the paid clock stops paying and the game says so. No paid boosts, deposit bonuses or mystery boxes. Publish the formulas. No streak that punishes a missed day. GamBits are not wages and MADx can fall. Roasts punch up and never touch earnings. Never flash earnings or put them on the share card.

### Workstream G$ — the GamBits economy, bug bounty and P2P market (built 2026-12-01)

**Founder's spec (2026-12-01), as built** on branch `claude/gambits-economy` (stacked on the pinball PR). **Reserve vault:** 10,000,000,000 GamBits, all held at genesis in `gambits_accounts` `vault:reserve`; every payout and every purchase credit comes out of it, every swap goes back into it, so **vault + all wallets = 10,000,000,000 at every commit** (checked in the database by the admin vault view and in the real-Postgres test). **Admin-only and encrypted:** the vault is readable only through `/api/admin/gambits` behind `gambits:vault` (master only); the journal is append-only (trigger), **HMAC hash-chained** with `GAMBITS_VAULT_KEY` (tamper-evident, verified in full), memos **AES-256-GCM** encrypted; balances and amounts stay in the clear on purpose so the database can enforce no-overdraft and conservation itself.

**Profiles and tracing.** Each profile has a wallet counter (`gambits_accounts`); `GET /api/v1/gambits/wallet`, `/gambits` and the profile page show balance, settled, settling and every journal line with its entry id and chain hash. **Not transferable:** no wallet-to-wallet journal entry can exist (a CHECK), and no route offers one. The profile page also carries the bug bounty opt-in and links to Market+, P2P, the bounty and pinball.

**Earning** (`lib/gambits/earn-rules.ts`, all server-observed, idempotent, per-rule and all-activity caps of 350,000 a UTC day, a platform daily budget, off until switched on): `pinball_run` (replayed score, inside the 4.5-hour paid clock), `pinball_mastery` (four firsts, once each), `presence_minute` (100 a verified minute, 60 a day; the server times the beats), `daily_login` (500, no streak), `profile_complete` (5,000 once), `email_verified` (2,500 once), `market_created` (2,000, 3 a day), `market_trade` (200, 20 a day), `referral_qualified` (25,000 fixed when the referee has an hour), `calibration_answer` (mapped; no questions source yet). Hooks are wired into profile, email verify, market create, market fill and pinball finish.

**Swap.** `100,000 GamBits = $10 of $MADx` at the **admin-set $MADx price** (no price source exists in the code; the swap refuses if unset or older than 24 hours), minimum 100,000 in steps of 10,000, **settled GamBits only** (credits settle after 7 days), GamBits back to the vault and $MADx minted against the beta cap in one transaction (`mintSwapWithin`, kind `gambits_swap`); the platform's swap page gains a live GamBits tab. No fee. **Risk to read:** a dollar-denominated payout means a falling $MADx price issues more $MADx per GamBit; the beta cap bounds it, the daily budget bounds the GamBits side, and `PRICE_MAX_AGE_HOURS` forces the price to be reset.

**Purchases.** 3 buys and $500 a calendar month (UTC) per profile; US only; credited at **50% of face** ($10 buys 100,000, credits 50,000) after the buyer accepts the versioned disclaimer (version and SHA-256 stored with the row); credited once by a **signed provider webhook** (`x-gambits-signature`, 5-minute window, unique payment reference) or by an admin; switchable off for the whole platform and on per tier (user, minor, cr8tr, vip, creatorVip). Tiers come from `profileTier` (tractioned markets and Golden Hand or Mythic cards; **no follower graph and no seat registry exist, so CR8TR and Creator VIP cannot be reached yet**). **No payment provider is integrated.**

**Bug bounty** (`/bounty`, `/api/v1/bounty/*`, `/api/admin/bounty/*`): opt-in per profile (policy version recorded), reports with severity bands (low 100,000 to 500,000 GamBits up to critical 10,000,000 to 50,000,000, proposed), five a day, https attachment links only, an append-only event trail, a triage state machine, and a reward paid from the vault in the same transaction as the status change (once). Hall of fame is opt-in. The Dev Scope's cash Immunefi bounty for contracts stays a separate plan (U3).

**P2P market** (`/market-plus/p2p`, `/api/v1/p2p/*`): **an extension of Market+, its own feature.** Stakes are $MADx beta credits escrowed through the one ledger (`escrowWithin`, `releaseWithin`), 48 hours to accept, winner takes the pot less the **flat 1.88%** (computed in micro-units, rounded down), a void refunds both in full; the rake is recorded on the offer (a treasury account is MASTER CF1). Settlement is by an admin until resolution is wired (S8). `/market-plus` is the hub tying Market+ to the profile.

**Upgrade timelock** (`contracts/src/MADUpgradeTimelock.sol`, `contracts/test/MADUpgradeTimelock.t.sol`): a `TimelockController` whose delay is always **24 to 48 hours** (constructor and `updateDelay` enforce it), no admin, an **emergency multisig** that can cancel any pending upgrade and freeze execution for at most 7 days (1-day cooldown), replaceable only through the timelock. Not deployed; Foundry runs on the PR.

**The security stack, per feature (founder: "extended and nuanced to all of these").** *Vault:* master-only permission, hash chain, encrypted memos, conservation check, append-only, `GAMBITS_KILL` stops every write, fail-closed without the key. *Wallets:* CHECK balance >= 0, no transfer path, one writer (`post()`), per-profile and journal advisory locks, idempotency keys. *Earning:* server-observed events only, per-rule and daily caps, platform budget, off switch. *Swap:* step-up re-authentication (a session signed in within 15 minutes), settled balance only, price freshness, cap-bounded mint, one transaction. *Purchases:* switch plus tier plus country gate, step-up, versioned disclaimer, limits under a per-profile lock, signed and replay-protected webhook, unique payment reference. *Bounty:* opt-in, rate limit, text-only rendering, https-only links, perms `bounty:triage`, event trail, reward inside its band and once. *P2P:* session wallet only (never the body), row locks, the pause guardian, escrow through the ledger, self-challenge refused. *Contracts:* timelock bounds, multisig cancel and freeze with expiry. Also: the market-create route took the creator wallet from the request body (now the session's), which let a caller inflate another profile's creator traction.

**Not built.** G$-1 a payment provider and its checkout page · G$-2 a `GAMBITS_VAULT_KEY` re-key tool · G$-3 the follower graph and seat registry the CR8TR and Creator VIP tiers need · G$-4 a treasury account for the P2P rake (CF1) · G$-5 P2P settlement from market resolution (S8) instead of an admin · G$-6 a cron for `expireOffers` · G$-7 passkeys and per-state geofence · G$-8 apply `0030` and `0031` with the Supabase cutover (S4) · G$-9 the deploy steps: set `GAMBITS_VAULT_KEY` (48+ random characters), `GAMBITS_PAYMENT_WEBHOOK_SECRET`, optionally `GAMBITS_PURCHASE_COUNTRIES`; sign in as master, open `/admin/gambits`, set the $MADx price and the daily budget, then switch earning on · G$-10 a real-device pass over `/gambits`, `/bounty`, `/market-plus` and the swap tab (none was rendered in a browser).

### Workstream H — bug hunt of `main`, 2026-12-01

A read-only hunt of `main` (`dfab90c`), concentrated on the money paths (MADx ledger, market fill, swap, relay, packs, auth). **Fixed on branch `claude/hunt-fixes`** (commit `1b04d9a`; CI and Unit Tests green on dispatch, 99 test files): the welcome grant could be paid twice under concurrent calls (now locks the account row); `madx/transfer` accepted any string as a recipient, so credits sent to a typo were lost (now a wallet address only, and both rows lock in one order, so opposite transfers cannot deadlock); `fill()` priced and recorded the raw spend while the ledger debited `round6(spend)` (now one rounding rule); `markets/[id]/swap` read a missing `outcomeIndex` as 0 (now a real integer only); the pack nonce was `sha256(wallet:count)`, which anyone could compute to screen wallets for rare packs (now HMAC keyed by `PACK_NONCE_SECRET`, falling back to `SESSION_SECRET`; VRF is still the provable fix); the in-memory rate limiter's map never shrank (expired windows are swept). **Not fixed, needs a decision:** the `madx/buy` limit (§3). **Not fixed, noted:** the trade guard keys a side by the raw body, so `"YES"` then `0` (the same side) can read as a flip and raise a false "high" flag.

### Workstream U — what the 2025-10-04 Dev Scope adds (read 2026-12-01)

**Source:** the MAD Upshot thread package (2026-11-23): `01_MAD_Upshot_Thread_Comprehensive.md` read in full; the verbatim spec (`02_…`, 4,682 lines) read through that digest plus its quests, P2P, lottery and always-time sections; the prompt guide not reopened. Only items rated medium-high or high and absent from this file are listed. **Superseded, do not adopt:** the 0.2% taker fee and its 80/10/10 split (canon is 1.88%), Base-first, the 1B supply and its allocation, the 5% P2P fee, the time-decay conviction formula (canon is the Cobb-Douglas conviction in the Engine Room), FID (use INP), and "MAD Upshot".

| # | Item | Value | Notes |
|---|---|---|---|
| U1 | **Layered security stack for the exchange and vault**, asked for in that thread and never produced | High | Contract (audits, formal verification, circuit breakers, per-market caps), custody (MPC or multisig on hardware keys, timelocks, separation of duties), oracle (dispute windows, multi-source fallback, bond sizing), application (WAF, bot defence, SSRF and CSRF, secrets), infrastructure (container hardening, SBOMs, signed images, network policy), detection (on-chain monitors, SIEM, runbooks), compliance (sanctions screening, transaction monitoring). Fold into S18. |
| U2 | **Upgrade and pause safety** | High | **Built 2026-12-01:** `MADUpgradeTimelock`, a 24 to 48 hour delay (founder, replacing the spec's flat 48) with an emergency multisig that cancels and freezes (Workstream G$). Not deployed. A UUPS plan still needs checking against what is deployed. |
| U3 | **Audit and bounty plan** | High | Three external audits by phase (the spec estimates $180K to $280K in total), on-chain monitoring, and an Immunefi cash bounty for contracts. **The in-platform bug bounty, paid in GamBits, is built** (Workstream G$). Before any real-money mainnet. |
| U4 | **Passkeys (WebAuthn)** | Medium-high | The server stores only a public key and the biometric never leaves the device. Drop the spec's "templates stored in an HSM", which contradicts this and is what would bring BIPA in. |
| U5 | **Compliance controls** | High | KYC tiers, sanctions screening, a per-market-type geofence (`regulatory_class` from 0029 is the hook), GDPR and CCPA export and delete endpoints, an age rule, responsible-play limits. Counsel first (§3). |
| U6 | **A real fiat on-ramp** | High | A provider widget (the spec: MoonPay, USDC, with Onramper as fallback) to replace the placeholder `madx/buy` (§3) and to confirm GamBits purchases through the signed webhook that is built (Workstream G$). **No provider is chosen.** |
| U7 | **Always-on daily markets** | Medium-high | A template market created every day by a schedule and resolved by a price feed ("Will BTC close above X today?"): a retention loop that fits Vercel Schedules and the resolution work (S8). |
| U8 | **P2P challenges** | Medium-high | **Built 2026-12-01** at the flat 1.88% (Workstream G$); settlement waits on resolution (S8). Team challenges and a leaderboard are not built. |
| U9 | **Achievements** | Medium | Badges for quests and milestones, soulbound; the pinball mastery bonuses (P-6) are the first candidates. |
| U10 | **Lottery** | Medium, high legal risk | Only as a no-purchase-necessary promotional draw, on VRF, after counsel. |
| U12 | **Step-up re-authentication** | Medium-high | **Built 2026-12-01** for GamBits swaps and purchases (a session signed in within 15 minutes). Not yet applied to a wallet change, withdrawal or admin action. |
| U13 | **Circuit breakers and caps on total value** | Medium-high | The spec's gradual rollout with TVL caps, per-user trade limits and pause-on-anomaly. `trade-guard`, the pause guardian and `GAMBITS_KILL` exist; a per-market cap and an automatic anomaly pause do not. |
| U14 | **Secrets rotation and an incident runbook** | Medium-high | Rotate API keys and database passwords every 90 days and signing keys every 180, with a written, drilled incident plan. **`GAMBITS_VAULT_KEY` has no rotation path yet (a §7 trap).** |
| U15 | **Quest anti-gaming** | Medium | Cooldowns on repeatable quests and one account per person; the GamBits earn rules apply per-rule caps and idempotency, not identity. |
| U11 | **Operations targets** | Medium-high | SLOs (API 99.9%, p95 under 500 ms, database 99.95%), backups every 6 hours with RTO 1 hour and RPO 6 hours, i18n (en, es, zh-CN, fr, de), heat maps and session replay, a CDP. |


### Workstream S — the 3.0 sprint plan (added 2026-11-16)

**One ordered plan.** It folds in: the 11 Nov outstanding list; the 13 Nov digest of every thread and handoff since 30 Oct; the 3.0 emails of 9–12 Nov (the fixes document, the maths upgrade, the DevScope in two parts, four addenda, the UGC open-market spec; they live in the founder's mailbox, not in this repo, so what this file needs of them is summarised here); and a perspective-shift pass over `main` @ `020b69d`. The DevScope says of itself that it was written **without reading the repo source**, so every state claim below was re-measured from the files on 2026-11-16. **Not run:** there is no `npm ci` in the agent container, so tests were counted, not executed. An earlier "12 seats" instruction file was superseded the same night by the nine-perspective version now in `.claude/skills/perspective-shift` (#223: three lenses, nine perspectives, six personas, three registers); there is no twelve-perspective review to carry.

**Rules for every sprint.** Sequential unless marked ∥. A sprint is done when `tsc`, `type-check:tests`, lint, `vitest` and `check-gates` pass **and** a named test fails without the change (mutation-checked). The founder merges (agents are refused). No production deploy without an explicit go-ahead, and deploy by Git source, because a CLI deploy can land STAGED. Money paths copy `fill()`: one transaction, `FOR UPDATE`, `spendWithin`. State the invariant, then the test, then the code. **Every diff is read against the 20-item security checklist (S18) before it is called done.** Estimates are guesses, not measurements.

**Hard holds** (everything else is negotiable in sequence, these are not):
1. The funding rate does not go live before Sim A (the drainer) **and** Sim B (the spike manufacturer) both pass.
2. VERSUS opens nothing until Sim E (the pair manipulator) **and** the cointegration refusal both fire.
3. The exposure gate is live before any spread market opens, not after.
4. No token claim goes into any deck until the supply question (S0, item 5) is settled.

**Do not build.** A trader-facing knob (volatility dial, a multiplier that moves the public price, a fee a trader can influence) · hand-picked cohort weights presented as dispersion · a new market family where a parameterisation does the job (VERSUS with pluggable legs gives cohort dispersion) · anything ahead of the validation harness · for the UGC market: a feed, in-platform uploads, a subjective question ("worthy of attention"), a token. **Publish the theory** (cost function, invariant suite, family structure, tail treatment) and **withhold the calibration** (`b` per market, cohort parameters, λ and branching thresholds, fee calibration).

#### Where `main` stands (measured 2026-11-16 @ `020b69d`)

| Piece | State |
|---|---|
| Sell path (`lib/lmsr-sell.ts`, #227) | **Built, no importer.** The live exit is still `faces/exit` → `requestExit` / `redemptionValue`, which returns a payout and **credits nothing**. `book_exits` and the exit-guard index (0028) exist **only on Supabase**. |
| Exposure gate (`lib/exposure-gate.ts`, #226) | **Library only.** Its one importer is `lib/spread-market.ts`; `canOpen` refuses every spread market until the gate is wired. |
| Resolution (`resolution-spec.ts`, `resolution-store.ts`, 0027, #220/#222) | **Built, no importer.** No route, no cron, and `fill()` does not close trading at `closes_at`. 0027 is Supabase-only. |
| Staking share (`lib/staking-share.ts`, #224) | **Built, no importer.** Old `STAKING_TIERS` still the only live staking maths. |
| Soft σ bound (`garchSigma`, #224) | **Live on the book, no golden values.** `master-maths` (116 files) still hard-clamps and **no workflow builds it**. |
| Not started | Funding rate (`perp-reports.ts` says "No funding rate" on purpose) · Engle–Granger cointegration refusal · VERSUS legs in the UI · season object · progression loop · UGC submission schema · Kyle λ, Hawkes, EVT, tail-dependence estimators · Sim A / B / E · the combination layer · parity fixtures. |
| Production | Neon, `main` @ `6e59006`; **#210 and #219–#227 are merged and not deployed.** Preview shares Production's database. Supabase holds 0001–0028, not connected to the app. |
| Supply numbers in circulation | 888,888,888 total (founder) · 270 million for sale (founder, 2026-11-09, confirmed) · 224,573,096 cap, deployed and enforced by the ledger · on-chain `totalSupply` 0 · the Crystex campaign read on 11 Nov: 8,887.1112 ETH × 25,267 per ETH = 224,550,638.69, i.e. 99.99% of the cap, **not** 270 million. The 11 Nov list records a founder ruling that where the contract says 224 million that is the limit. Both statements are on file and they disagree. |

#### Perspective-shift pass (nine perspectives, read from the files above)

*Decision: build order for 3.0 from `main` as it is, not as the DevScope assumed it. Nuance: the maths is mostly written; what is missing is the wiring, the database it needs, and a check that anything still agrees with it.* This is a compact pass, not twenty-seven full readings: perspectives 4 and 6 carry only inherited findings (one operator; coefficients held server-side) and are logged, not blocking. R was **not** computed: the loss sizes it needs are not known, so the ranks below are ordinal and say so.

**Harmonic (blocks now)**
- Five engine libraries have no caller and the live exit pays nothing. | #3 | Auditor, Drainer | Quantified (0 importers, grep) | derived
- Production's database is not the repo's schema: Neon last read with 0001–0014, Supabase 0001–0028, and `schema:verify` now fails against Neon by design (G1). Any wiring that reads `book_exits` or `resolution_specs` breaks production until the cutover. | #1 | Auditor | Quantified | derived; Neon state last read 2 Nov, unverified today
- `garchSigma` changed live pricing with no golden values, while the Kotlin and Python engines still hard-clamp and no CI job builds them: two engines disagree and nothing checks. | #7 | Statistician, Drainer | Quantified | derived
- No token claim is safe in a deck (supply row above). | #9 | Auditor, Insider | Argued | founder's statement plus derived

**Chaotic**
- *Flips at scale when `BETA_PHASE` opens:* exposure rules 1 and 3 are per account and the attacker is per person. Rule 2 (the house cap per subject) still holds. | #8 | Sybil | Quantified: the cost of a second account is not measured | assumed
- *Flips when real revenue exists, or when S11 lands:* the staking share (8.88% of net revenue) and the progression loop draw on one line with no priority order. | #5 | LP | Argued | derived
- *Flips when a user sees a loss with no warning:* the sell path is lossy by design, and a large exit moves the price against itself. The UI must show it before confirm. | #2 | LP | Imagined | derived

**Convergent**
- Every state that cannot settle returns stakes: untaken Paseome branches (decided 2026-08-27), a deleted, private or metric-less UGC post (void and refund), a cancelled market (final, 0027). Customer wants it because stakers are people; Technical wants it because without it the price is not a martingale. | Customer↔User + Technical↔Societal | Auditor, LP | Argued | founder's statement plus derived

**Absent**
- Whether a platform's terms allow settling a market on its public numbers, and whether named-subject markets need a licence. UGC and the spread family both settle on third-party figures. | unverified; counsel
- The third principle (simple enough to play) has no sprint in the 3.0 scope: eleven phases of machinery behind one screen. S14 adds it.

**Roots:** (1) built-but-unwired libraries · (2) copies that nothing compares: production database against the repo's schema, TypeScript against Kotlin and Python · (3) per-account controls against a per-person adversary · (4) one revenue line promised to several consumers.

**Ranked.** Small and confident: 1. parity fixtures (S2) · 2. the truth pass (done in this PR) · 3. the UGC submission schema, schema only (S13a). Needs your call: 4. the ledger kind for sale proceeds · 5. one sentence on supply · 6. the Supabase cutover credentials · 7. what a second account costs. **Change:** cutover and fixtures before sell wiring. **Leave alone:** the 1.88% fee, the settled decisions in §3, the proofs already merged (#226, #227).

#### Build order revision: the new maths first (2026-11-17)

**The old order, quoted back.** Founder, 2026-11-17: *"ticket guard, then a single real sell path, then the exposure gate, then the spread family. One sell path, not two."* The plan committed on 2026-11-16: S0 founder unblock (∥) → S1 truth pass → S2 parity fixtures ∥ S3 harness → S4 Supabase cutover → S5 sell path → S6 ledger gaps → S7 exposure gate → S8 resolution → S9 measurement (∥) → S10 spread family → S11 seasons → S12 agents → S13 UGC → S14 UX (∥) → S15 backlog → S16 repeat audit, with S17 containers and S18 security alongside. The brief's first source, `docs/MASTER_MATHS_AND_ALGORITHMS.md`, does not exist: the maths document is PART VI and VII of this file, and the code (`verify/lib/gambit-game-math.ts`) wins over both.

**The seven maths items as the code stands (read 2026-11-17; tests not read unless stated).**

| # | Item | State in the code |
|---|---|---|
| M1 | Path independence | **Partly done.** `calculateMppPrice` (`lib/mpp-math.ts:74`) still multiplies by `userMultiplier^2.23`; it is marked deprecated but is still reached by `generateStochasticSeries` → `/api/v1/mpp/simulate`, and `components/conviction-charts.tsx:376` carries its own copy. Its replacement, `calculateBookPrice` plus `accountPayoutFactor`, exists (`mpp-math.ts:43,60`). **A second path dependence the brief does not name:** the book's liquidity scale α is a function of *cumulative volume* (`lib/lmsr-sell.ts` header), and volume only rises, so the same end state reached by different trades can cost differently. The sell path patches the round trip (a sale uses the lower α) but not the general case. ‹derived from the comments; not tested› |
| M2 | Homogeneity | **Confirmed.** `calculateConviction` (`gambit-game-math.ts:301`): t^1.35 · c^0.75 · d^1.45 · p^1.15 · M_nft · L_θ. The four exponents sum to **4.70**, so scaling every input by λ scales the score by λ^4.70 (doubling gives ×26.0; ten times gives about ×50,000). The slide's fifth term, (1 + π^0.9), and any satire term are not in the code. ‹consumers of this function not read› |
| M3 | GARCH clamp | **Mostly done on the input.** `garchSigma` uses a smooth `softClamp` (#224): continuous, strictly increasing, never reaching 0.09 or 0.68. Still hard: `garchAmplification` clamps its own input with `Math.min(SIGMA_MAX, …)` (`:469`); the `PLATFORM` comment still says CLAMP; `master-maths` (Kotlin, Python) still hard-clamps. No proof exists beyond what #224's tests assert ‹not read›. |
| M4 | Shield band | **Confirmed.** `calculateShieldPremium` (`:198`) is 2%–4% of stake chosen by a **trader-facing dial** (`premiumTier`); whale is a flat 3%. The risk formula Stake·P(win)·σ·0.35 exists and is clamped into the band (`:568`). |
| M5 | Staking source | **Library built, not wired.** `lib/staking-share.ts` pays 8.88% of net revenue by weights 0.88 / 1.88 / 2.88 / 3.88 (no importer). The live `STAKING_TIERS` (`:61`) still carries **fixed APYs** (Silver 18.8%, Gold 28.8%, MAD Tier 38.8%) with no funding line. The "0.88% take" is in neither the code nor the docs searched: the only take is the 1.88% rake. |
| M6 | Unbounded inventory | **Not built.** DL-LMSR (`LMSR_DEFAULT_B` 1,200) backs the market book, swap, factory and Paseome; perps hold conviction positions with no maker book (`perp-store.ts` has no LMSR). A leg roll exists (`perp-store.ts:189`, `lunar-legs`) ‹what it does to open inventory not read›. No inventory cap and no loss cover exist. |
| M7 | VERSUS | **Specification only.** `lib/spread-market.ts` has the logit spread and a validator; `canOpen` refuses every market. Not in the code: DL-LMSR on S, the EWMA anchor, the funding term, the Engle–Granger test, the pairing gate. |

**The new order, and why each item moved.** The maths keeps your order (M1 to M7); nothing below reorders it.

| New | Item | Old | Why |
|---|---|---|---|
| 1 | Ticket guard (0028) | 1 | Unchanged. Written and tested; it reaches production only at the Supabase cutover (S4). |
| 2 | **M0**: parity fixtures and harness stubs (was S2 + S3) | after the sell path | **Moved to the front.** M1 to M3 change prices everywhere; without golden values a regression cannot be told from the intended change. It also turns the homogeneity invariant into a failing test before M2. |
| 3 | **M1** path independence | new | Your #1, and a prerequisite for the sell path: a sale must pay through a cost function that does not depend on how the book got here. |
| 4 | **M2** homogeneity | new | Your #2. |
| 5 | **M3** clamp | new | Your #3. Small: the input side already shipped. |
| ∥ | S4 Supabase cutover | 4th | Runs beside M0 to M3 on the founder's inputs; the sell path (0029) and resolution cannot ship before it. |
| 6 | Single sell path (S5) | 2nd | **Moved from 2nd to after M1.** Only the *flag flip* needs M1's α decision; the code is merged and the wiring sits behind `SELL_PATH_ENABLED`, so if you want it first it can merge first. One sell path stays: the locked-price redemption is retired when it ships. |
| 7 | **M4** Shield off the book | new | Your #4. Needs a sign-off (below). |
| 8 | **M5** staking funded or removed | new | Your #5. Needs a sign-off (below). |
| 9 | **M6** inventory control, roll, loss cover | new | Your #6. Must precede any funding rate and M7: both need a bounded book. |
| 10 | Exposure gate wired (S7) | 3rd | Order against the spread family unchanged. After M6 only because the gate's caps are sized from M6's bound. |
| 11 | **M7** VERSUS, the spread family (S10) | 4th | Still last. Now specified by your item 7. Hard holds 1 to 3 stand. |

S6, S8, S9 (∥), S11 to S16 keep their places.

**Conflicts with your guardrails, for your call.** (a) M4 asks to price the Shield off the book, but the 2%–4% band is on your do-not-change list. (b) M5's fixed APYs belong to the staking ladder signed off on 31 Jul 2026. (c) M2 changes the MADConv exponents. None of these is edited until you sign off.

#### M0 to M7: the maths sprints

**M0 (≈3d) = S2 + S3.** Golden values from the TypeScript engine, the invariants as failing tests, Sims A, B, E and the combination layer as failing stubs. New invariant stubs: *same net position, any trade order, same price*; *MADConv is homogeneous of the chosen degree*; *Shield premium revenue covers payouts under adverse selection*; *worst-case maker loss per leg ≤ the reserve*.

**M1 (≈2d) path independence.**
1. Property test: for random trade sets reaching one net state, every order gives the same final price and total cost (within 1e-9). It will fail today wherever α uses cumulative volume.
2. Decision: make α a function of **net open interest** (a state variable) instead of cumulative volume, keeping the sell path's round-trip guard. *Proposal, unproven.* It changes prices, so it needs your sign-off.
3. Remove `userMultiplier^2.23` from every displayed price: `generateStochasticSeries`, `/api/v1/mpp/simulate`, the chart copy in `conviction-charts.tsx`. `accountPayoutFactor` stays in the account's own payoff only.
4. Exit: the permutation test passes; two accounts with different multipliers quote the same price (pinned) and receive different payoffs.

**M2 (≈1d + your decision) homogeneity.** Option A: normalise the exponents by 4.70: t 0.2872, c 0.1596, d 0.3085, p 0.2447 (sum 1.0000); doubling every input doubles the score. Option B: keep 4.70 on purpose and publish what it means: a position ten times larger scores about 50,000 times more, so concentration wins and large positions must be capped. The fifth term and the satire term are either defined or dropped from the slide. Exit: a homogeneity test at the chosen degree (it fails today for degree 1).

**M3 (≈1d) clamp.** Decision: bound σ **softly at the input** (shipped) and soften the amplification's input; do not hard-clamp the price response. A hard bound makes the response flat beyond the edge, which is the tradeable kink. Proof obligations, as tests: continuous and C¹ at 0.09 and 0.68; strictly increasing everywhere; the derivative bounded below (no dead zone) and above (a cap on the price move per tick); a 100,000-point sweep, with the old hard clamp as the control that must fail. Update the Kotlin and Python oracle (strict xfail). **Unproven until the sweep exists.**

**M4 (≈2d + sign-off) Shield off the book.** Remove the `premiumTier` dial from the trader surface. Premium becomes the book-implied expected payout: P(loss) from the book's price × recovery % × stake × (1 + a safety margin), computed server-side; the trader sees one premium and one recovery %. Two ways to hold the band: (i) keep 2%–4% as the range and price inside it from the book, which still leaves adverse selection at the 4% ceiling; (ii) lift the band so price equals risk, the clean fix, which needs your sign-off. Exit: an adverse-selection simulation in the harness reports premium revenue against payouts for both.

**M5 (≈1d + your decision) staking funded or removed.** Funded version: budget = 8.88% of **net** revenue (`STAKING_BUDGET_SHARE`), weights 0.88 / 1.88 / 2.88 / 3.88, zero revenue pays zero, and tier APYs become *implied* rates computed from the last period, never promised. Arithmetic, derived from the §5 waterfall example (a 10,000-volume market at a 40% creator share: 75.20 creator, 32.49 community, 80.31 platform net): the budget is about 7.13 per 10,000 of volume, so each 1 of staking reward needs about 1,400 of volume, and 18.8% on 1,000,000 staked needs about 263 million of volume a year. Check against the real waterfall before quoting. Steps: wire `staking-share` where `STAKING_TIERS.apy` is shown (deck, `portal-tab`, `knowledge.md`); find or drop the "0.88% take". Exit: Σ distributions ≤ 8.88% of net in every period, including zero, and the UI says nothing is paid in a zero-revenue period.

**M6 (≈3d) inventory.** (1) A hard bound on net inventory per book with `b` rising beyond a knee, so price impact steepens without ever becoming infinite. (2) A roll: at each leg close the book marks to the anchor, crystallises P&L against the reserve, carries open positions forward at the marked price (the season CARRY pattern) and resets inventory. (3) A named loss cover sized to the inventory bound times the worst one-leg move (b·ln n for a resolving market), funded from a stated rake line; a book with no cover does not open. Invariant: worst-case maker loss per leg ≤ the reserve. Exit: Sim A walks a thin book across many legs and the loss stays inside the cover. Design, not built.

**M7 (≈4d, after M6, S7 and M0) VERSUS.** S = logit(p_A) − logit(p_B) exists. To build: DL-LMSR on S (S is continuous, so the market needs a binned or scalar maker, a design decision ‹open›); an EWMA anchor S̄ updated per tick; funding κ(S − S̄) per leg to pull the pair back; an Engle–Granger test (regress one leg's logit on the other over at least N ticks, test the residual for a unit root, refuse the pair unless it rejects at 5%; critical values per MacKinnon ‹verify the exact value before coding›); a hard pairing gate before a pair exists (both tapes long enough, evidence independent, exposure gate live). κ and the EWMA span stay server-side. The price tape exists for markets (`market_prices`); the storyline tapes were not read. Exit: on simulated pairs with a known answer the test refuses a random-walk pair and accepts a cointegrated one; Sim E passes.

**Three principles check.** Knobs that must go from the trader surface: the Shield `premiumTier` dial (M4); any κ or EWMA control (M7). Calibration stays server-side throughout.

#### State of the maths items, 2026-11-19 (merged as #237; the Engine Room is `docs/maths/MAD_GAMBIT_MATHS_ENGINE.html`)

**Everything below is library code with tests, not wired into any route, and no canonical constant changed.** Each library is in `verify/lib`; the Engine Room's §14 to §20 say the same in prose.

| Item | State | What is left |
|---|---|---|
| **M0** parity fixtures and harness | **Not built.** The invariants exist as tests of the new libraries (path independence, homogeneity degree, Shield solvency, loss ≤ cover), not as golden values for the live engines and not as a Kotlin and Python comparison. | Golden values from `gambit-game-math.ts`; the `master-maths` Gradle and pytest job (S2); Sims A, B, E as harness stubs (S3). |
| **M1** path independence | `path-independent-cost.ts` + test: any order costs the same within 1e-9; the live rule fails the same test. The α′ term costs 1.9% of the marginal at a sample book. | Founder sign-off (it changes prices); measure α′ on real books; remove `userMultiplier^2.23` from `/api/v1/mpp/simulate` and the copy in `conviction-charts.tsx`. |
| **M2** homogeneity | `conviction-scaling.ts`: both options built, degree 4.70 measured (×25.99 on doubling). | The founder chooses normalise (degree 1) or keep 4.70 and cap. The exponents are canon. |
| **M3** clamp | Soft bound on σ shipped (#224). `volatility-bound.ts` + a 100,000-point sweep: soft passes, the old hard clamp fails as the control. `amplificationSoft` built. | Swap `garchAmplification` to the soft input; the `PLATFORM` comment still says CLAMP; strict-xfail oracle for the Kotlin and Python engines (they still hard-clamp). The sweep covers TypeScript only. |
| **M4** Shield off the book | `shield-book.ts` + an adverse-selection simulation: a flat 3% band pays out over 3x its revenue; the book price is solvent at a 15% margin; **a correct book is still selected against by an information edge** (loses about 5% at ±0.2). | Sign-off to lift the 2%–4% band; remove the `premiumTier` dial from the trader surface; the real margin (server-side). |
| **M5** staking funded | `staking-share.ts` (earlier). Arithmetic: ~1,400 of volume per 1 of reward at the 40% rung. | Wire it; find or drop the "0.88% take"; sign-off against the 31 Jul 2026 ladder. |
| **M6** inventory | `inventory-bound.ts`: bound, cap, roll, cover, Sim A on a thin book (300 legs inside the cap). Under the proposal the worst case is b·ln n. | **Decide what a roll carries** (resetting inventory while leaving holders a live claim is inconsistent; as built, holders are paid at the mark); what "b rising beyond a knee" means (it flattens impact and raises b·ln n); no funding rate before Sims A and B. |
| **M7** VERSUS | `spread-machinery.ts`: EWMA anchor, funding, Engle–Granger refusal (size 5.05%, power 100% at T = 250, MacKinnon N = 2 constant values verified against the published table), pairing gate. `market-diagnostics.ts`: Kyle λ, Hill, tail dependence, a Fano-factor Hawkes estimate. `no-trade-reasons.ts`. `canOpen` still refuses every market. | The scalar or binned maker on S (design decision); wire the exposure gate behind a row lock (S7); Sim E; EG lag choice and both regression directions on real tapes. |

**Boardy's foundations not finished:** the Bregman family and the regret equivalence are "to establish" (no proof); a fitted Hawkes estimator with an interval; the list of risk controls built on a variance (Hill); the exposure gate stated in tail-dependence terms; the data showing belief and record diverge (1.1). **S19 foundation code** (`lib/families/*`, `family-switch.ts`, `upstream.ts`, `payout-vector.ts`, `over-under.ts`, `db-config.ts`, `components/family-boundary.tsx`, `sql/0029_family_controls.sql`) is built and wired into nothing; **0029 is applied nowhere** (Supabase cutover pending).

#### Discrepancy register (APPROVED 2026-11-17; applied in part, see below the table)

Checked against this repository only (the app, `site/`, `datahouse/`, `docs/`). The decks for the revenue, location and team pages are in `MADdegen/MADGambit-Presentation-Engine` and `OV-Deck-2026`, which I did not read.

| # | Claim | Where it appears (found) | Contradiction | Correct per | Exact edit | Type |
|---|---|---|---|---|---|---|
| 1 | Tranches: $15K–$20K infrastructure, $300K–$500K bridge | `components/whitepaper-sheet.tsx:30` (in the app), `public/pitch/3min.html:278,284`, `docs/boardy/execution-package/09` and `10` decks, 12 files under `docs/boardy/` | Your current asks: $25K–$35K infrastructure ($50K ideal); first close $250K–$300K released against pilot milestones, inside a $1.48M seed | Founder, 2026-11-17 | Replace both tranche lines in `whitepaper-sheet.tsx` and `3min.html` with the new asks. In `docs/boardy`, add a "superseded 2026-11-17" banner to the retired CANONICAL_NUMBERS (git history) and `INVESTOR_PRESENTATION`; do not rewrite history. | copy |
| 2 | Seed "$1.24M–$2.48M at $12M pre" | `whitepaper-sheet.tsx:8,30`, `public/pitch/index.html:2968,3111,5489,5631,5957`, 15 files in `docs/boardy/` | $1.48M seed | Founder | Replace with "$1.48M seed" at those lines; keep "$12M pre" only if you confirm it | copy |
| 3 | "$360K–$500K early seed; $15K–$20K infrastructure" (exec brief) | **Not in this repository** (app, decks, site, docs searched) | Cannot verify here | n/a | Locate the brief; correct it where it lives | copy, outside |
| 4 | Four Year 3 figures | **Corrected 2026-11-17 (the first draft said no app surface carried any; its search was cut off).** The in-app decks (`public/pitch/index.html`, `madhats-gambit.html`) carry the retired **$154.5M** 21 times, "$132M–$154.5M (Cons/Base)", "Y1 $30.9M → Y2 $92.7M → Y3 $154.5M" and a $9.6M figure; `whitepaper-sheet.tsx` carries $139.6M base and $177.7M bull; 11 `docs/boardy` files carry $139.6M and $154.5M with the stream split flagged unreconciled; $121.4M appears only in `site/FACT_LEDGER.md`, as superseded. $48.0M, Y2 $27.5M and Y4 $190.5M are not in this repo. | Four values for Year 3 | None established | You choose one model and label it a target, not a forecast; the model needs a re-run; then every surface matches | copy and model |
| 5 | "888,888,888 cap" | `app/preview/page.tsx:577`, `app/swap/page.tsx:27`, `components/portal-tab.tsx:37`, `components/whitepaper-sheet.tsx:27`, `content/madhatr/knowledge.md:218`, `public/pitch/index.html:2624,2645` (`site/index.html:283` already says "design supply") | These call 888,888,888 a cap or supply; the deployed cap is 224,573,096 and `totalSupply` read 0 on 2026-11-09 | Chain and code for the cap; the founder for the design total | After your one-sentence ruling (S0 item 5): "design supply 888,888,888; 270 million for sale". Until then remove supply figures from public copy. | copy, blocked on decision |
| 6 | "Total supply zero" on madgambit.io | `site/index.html:297` says so on purpose ("read directly from the chain on 2026-11-01 … total supply 0") | The deck says a fixed 888,888,888 | The site is honest; the deck is not | Fix the deck, not the site. The live site was not re-read today ‹verify›. | copy |
| 7 | Registered location | The repo's canon is New Mexico, filed Q1 2026 (`docs/boardy/the retired CANONICAL_NUMBERS (git history), checked there against the filing PDF). Wyoming appears only in notes about an external deck. Dubai appears only as a target geography. "Wyoming TBC" is not in this repo. | A company record and a profile entry outside the repo name other places | Founder to confirm entity and registered office | Footer, site and data room all take the confirmed entity | copy |
| 8 | "Co-founders" | `site/index.html:407-412` ("Three co-founders": a COO and a Head of Economics and Finance); `public/pitch/index.html:6095-6096` and `madhats-gambit.html:3580-3581` (a CAIO/CIO and a COO, with a different second name); `knowledge.md:154` | The same first co-founder has two titles; the second co-founder is a different person on the site and the decks | The cap table (not in the repo) | Until you confirm, remove "co-founder" from every surface and the concierge's keywords | copy |
| 9 | IP register: 23 entries, 14 implemented, 2 verified; 94% | `site/index.html:349-350`; `site/FACT_LEDGER.md:31` records that the IP hot sheet itself lists 15 entries ("12 of 15 in code today"). The 94% slide is not in this repo. | The register and its source disagree; two scoring styles | The verified count | Show 2 verified only; drop the 94% | copy |
| 10 | "Three perp families are live" | `public/pitch/index.html:3961,4024,4039` ("LIVE MARKETS", LIVE badges on sample cards); `components/tournament-arena.tsx:22` and `nft-saga.tsx:25` set `status: "live"` on demo rows. `site/index.html` ("In the beta") and `datahouse/index.html` ("private-beta app … free-play $MADx") are already correct. | Perps debit the ledger (T1 phase 1) but `faces/exit` pays nothing, there is no sell path in the book, and production is a closed beta | Code and deployment state | Relabel `LIVE` as "Beta, buy-only"; define live as deployed and reachable by a user. The two demo rows are a code change. | copy and code |
| 11 | Alpha: 196 of 200, 81% | **Not in this repo.** `knowledge.md:65` already forbids the concierge from quoting alpha results. | A preference result is being read as retention; participation was anonymous | Founder | Where it is used: "81% of 196 recruited creators preferred this build in a forced choice (anonymous; not retention)"; no participant named | copy, outside |
| 12 | 15,000 sign-ups | Labelled "a waitlist, not active users" everywhere in the repo (`datahouse/index.html:54`, `docs/boardy`) | None in the repo; unlabelled uses would be in the external decks | Founder | None here | none |
| 13 | Peer table | No Novig or Lit rows in this repo. `public/pitch/index.html:2610-2633` carries "Polymarket Vol $21.5B 2025 YTD" and "Kalshi Rev $260M 2025" tickers with no source | Unverified figures | n/a | Cite a source or delete those ticker items | copy |
| 14 | TAM $167B | `public/pitch/index.html:2618,2639,2920-2939,5413,5508` ("$2.9T+", "$30B Prediction", "$167B+ TAM"); `site/FACT_LEDGER.md:47` lists a $167.7B TAM as superseded | No method or source | Founder | Footnote the source and method, or drop | copy |

**Applied 2026-11-17 on your approval (PR #234).** Rows 1 and 2: the new asks and the $1.48M seed in `whitepaper-sheet.tsx`, `3min.html` and both in-app decks (15 seed occurrences), and a "superseded" banner on the retired CANONICAL_NUMBERS (git history) and `INVESTOR_PRESENTATION`. Row 5, in part: supply figures removed from `app/preview`, `app/swap`, `portal-tab`, `whitepaper-sheet` and `knowledge.md` (the concierge is now told not to quote a supply or a cap), and the four supply tickers in the decks. Row 8: "co-founder" removed from the site, both decks and the concierge keywords (names and role titles kept). Row 9: the site shows the 2 verified entries only. Row 10, in part: the 12 LIVE badges in the decks now read BETA. Rows 13 and 14, in part: the Polymarket, Kalshi and TAM tickers, the $2.9T stat and the TAM term row. **Second round, on your answers (2026-11-17).** Both in-app decks: every supply or cap figure first read "224.6M … Limited Sale Supply" (the deployed contract's cap, 224,573,096; founder's ruling, 2026-11-17) and the "Hard-capped · Immutable" line reads "Minted on purchase"; the token ticker reads "0.00888 · Minted on purchase*" with the asterisk explained in the `index.html` disclaimer (`madhats-gambit.html` has no disclaimer block, so its asterisk has no footnote yet); the $167B is kept and marked "under validation"; the landscape chart keeps only our own Year-3 volume bar, retitled "Year-3 volume target (modelled, not a forecast)". **Third round, the supply ruling (2026-11-18).** Founder's rule: show **888.8M as Total Supply** and **224.6M as Sale Supply**, together and labelled, wherever supply appears; the 45 / 15 / 15 / 15 / 10 donut, the allocation table and the 10% line (88,888,888 $MADx) stay and are labelled the **design allocation** of the 888.8M. Applied: both in-app decks (stat blocks "888.8M / 224.6M · Total / Sale Supply", the metric and KPI tiles, the badge, the donut centre "888.8M · TOTAL SUPPLY", the section subtitle, the footer, the branch tooltip, the table title, the allocation card, the 10% lines and the disclaimer wording), `app/preview`, `app/swap`, `portal-tab` (two rows), `whitepaper-sheet`, `knowledge.md` (the concierge now gives both figures, labelled and together, in place of "do not quote a supply"), `site/index.html`, `datahouse/index.html` and `site/FACT_LEDGER.md`. The contract's on-chain `totalSupply()` is shown as "minted to date 0" so it cannot be read against Total Supply. Code constants are untouched (`MADX_FIXED_SUPPLY` 888_888_888, `MADX_BETA.cap` 224_573_096) and still pinned by `madx-supply-canon.test.ts`. **Caveats:** 888.8M truncates 888,888,888 (which rounds to 888.9M); the seed row reads 88,888,888 in `index.html` and 88,888,889 in `madhats-gambit.html`, and the allocation sums to 888,888,888 only with the latter; the ledger records the contract cap as owner-modifiable, so Sale Supply 224.6M is the current limit, not an immutable one; `madhats-gambit.html` still has no disclaimer block for the ticker asterisk. **Still open:** the 88,888,888 / 88,888,889 mismatch between the two decks; ~~the Year 3 figures of row 4 and the unsourced market sizes~~ (replaced 2026-11-18 by the benchmark-based projection and the sourced TAM, SAM and SOM; see "Applied" in the revenue section); the remaining Kalshi and Polymarket mentions in deck prose and tables; the two code demo rows with `status: "live"` (tournament, saga), left alone as game fiction.

**Market-size sources, researched 2026-11-17 (row 14).** No credible source sizes continuous perpetual prediction or conviction markets as a category. The nearest live analogue is Kalshi's crypto perpetual futures (the first CFTC-approved US perps, 2026-05-29; about $16.1B of volume by 2026-07-09 per Reuters), whose volume quality is questioned: CNBC (2026-09-30) reports volume 42 to 66 times open interest. Adjacent pools, all **notional volume, not revenue**: (1) **Crypto perpetual futures:** $61.7T in 2025, up 29% (CryptoQuant, 2026-01-12); total crypto derivatives about $85.7T (CoinGlass) and perps $92.9T (CoinGecko); perps are about 93% of crypto derivatives trading (Cornell SC Johnson, Feb 2025); an academic series of $8.6T (2020), $52.0T (2021), $39.3T (2022) (He, Manela, Ross, von Wachter, arXiv 2212.06888). Perp DEXs: about $6.7T in 2025 (other sources run to $8T), a peak near $1.2–1.4T in October 2025, $699B in March 2026, $187.9B over the 7 days to 2026-11-17 (DefiLlama). (2) **Binary prediction markets:** Kalshi plus Polymarket monthly volume $4.5B (Sep 2025), $25.7B (May 2026), $53.0B (Jul 2026), $47B (Aug) (Pew Research Center, 2026-05-27 and 2026-09-23, from The Block; taker notional at $1 per contract). My sum of Pew's table gives about $51B for 2025; CertiK reports $63.5B including other venues, against $15.8B in 2024. Lifetime volume passed $150B in April 2026 and sector open interest was $1.11B on 2026-05-01 (Galaxy Research). Polymarket is raising above a $20B valuation and Kalshi is reportedly in talks at $40B (CNBC). (3) **The $167B** matches the 2025 US legal sports-betting handle (reported via the American Gaming Association; its revenue was $16.96B), not a prediction-market TAM; the deck's figure predates that report (`site/FACT_LEDGER.md` dates it to September 2025), so its origin is unknown. **Caveats:** a Columbia study found wash-like trading was about 60% of Polymarket International's weekly volume in December 2024, 20% in October 2025 and negligible by April 2026; volume is not revenue; the Kalshi perps figures are the company's own. A defensible TAM for this product has to be built bottom-up (a volume pool times a take rate) and labelled as modelled. Rows 3, 4, 7, 11 need your facts.

Also found: the brief's `master-maths` count is right (103 Kotlin sources, 2 Python files, 153 files in all, no workflow). **Screens I could not check against the register:** the logged-in app screens behind the beta gate (open markets, profile, creator earnings) were not run, only read as code.

#### Market-type coverage audit (2026-11-18)

**What was read.** Drive: the first 40 hits for "conviction market", "prediction market" and "MAD Gambit" (more pages exist); read in full or by keyword: the Perpetual Epiphanies sheet, the Outlier Ventures *Conviction Markets* paper (March 2026), the `#MADUpshot` Prediction Parlor scope (295,000 characters, keyword extraction only), the Azuro / PredictOS analysis, *System State v2* (May 2026), *Master Build v3.1* and the Claude Code operating handoff. **Not opened:** the Engine Room and Sovereign Protocol Maths docs (the maths was folded in earlier), the sprint v1.2 file, the customer-segment and tickers docs. Gmail: 40 of an estimated 201 threads listed; read in full: Boardy's master product sheet (2026-11-18, six families) and the 90-day research (2026-10-11). Session transcripts: 7 hits for "conviction market" (snippets only). Artifacts: 23 listed, none reopened this pass. Repo: the working tree and its 9 remaining branches (S0 item 11: no branch holds anything `main` lacks). GitHub: the `The-MDC` and `maddegen` repo lists; the MAD-named ones are MAD-MPP-2.23, madgambit-mpp, the MADGambit-Official-MMP mirror, MAD-Gambit-Site, MADGambit-Presentation-Engine, Astryx-for-MAD-G, podman-MAD-Gambit, The-MADDEGENS, MAD-Scandal-Corpus and MANIACs; the forks of Augur, reality.eth, UMA and a Polymarket agent are references, not canon. The smaller MAD repos were read through the GitHub API as a keyword scan (nothing cloned): MAD-Gambit-Site (30 files) and MADGambit-Presentation-Engine (16) carry the same deck and engine-room material as this repo (saga, perpetual, Z-Liar, Gossip-Cop, progression, binary, conviction market; Over/Under appears only in decks and the maths engine room, never as code); MANIACs (10) holds the card-game master reference, which names over/under, scalar and multi-outcome once each; madgambit-mpp (29), The-MADDEGENS (90) and MAD-Scandal-Corpus (6) hold no market-type material beyond a few mentions; Astryx-for-MAD-G (10,384 files) and podman-MAD-Gambit (3,875) have no MAD-named paths and were not read further. **No market type appears in any of them that is not already in the table below.** **Claude-titled repos (25 across `The-MDC`, `maddegen` and `MADdegen`):** 23 are forks of public tooling (the AI SDK, repomix, Claude Code workflow, router and hooks collections, the agent SDKs, skills and plugin collections) with no MAD-named paths; their contents were not read. The two that are the founder's own are `My-Claude` (private, mirrored under both account names, 34 files) and a fork of `everything-claude-code`. `My-Claude` holds a unified-memory plugin, a skills index (`MAD-SKILLS-MASTER-v3.md`, with a proprietary-maths protection rule and a `prediction-conviction-trader` skill named but not stored), math-kit stubs that point back to Drive, and an **onchain-ops plugin with two prediction-market skills**: Polymarket's order book (three auth levels, the neg-risk exchange split, order types) and Gnosis Conditional Tokens with UMA resolution (ID chain, split, merge, redeem, **payout vectors**). It defines no market type that is not in the table; it supplies finding 7. **Outside sources:** InGame (updated 2026-10-20: binary, categorical, scalar), Kalshi's own page (combo markets), Wikipedia (combinatorial; Metaculus numeric and date ranges), and the Kalshi perpetuals and Hyperliquid HIP-4 findings already in the market-size paragraph above. Mention markets, and Manifold's poll, free-response and bounty types, are from my own knowledge and were **not re-checked**.

| # | Type | Canonical reference | MAD Gambit today | Evidence | Next |
|---|---|---|---|---|---|
| 1 | Binary YES / NO | everywhere | **Built** | `market-book.ts`, `lmsr-book.ts`, `POST /api/v1/markets`; the default shape of Progression and Saga | S8 resolution |
| 2 | Categorical (one of n) | Augur, Polymarket, Kalshi; System State "3 to 10 outcomes" | **Engine only** | `market_book.outcomes` is n-ary; `open-markets-store.ts:179` creates Yes / No only; the CIRO sheet sanctions only Continuous and Over/Under as non-binary | a ruling (D2), then a creation path |
| 3 | Over/Under on a figure | Kalshi thresholds; Parlor | **Contract only** | `MADMarketFactory.sol` (pari-mutuel); **0 files** in `app`, `lib` and `components` | first non-binary to wire (S19-4) |
| 4 | Range, bracket, scalar | Augur scalar, Kalshi ranges, Metaculus numeric | **Missing** | only Parlor "scale" | after row 3 |
| 5 | Dated ("by date") | Parlor "time-based" | **Built** as a horizon | `estimateHorizonDays`; Progression to 45 d, Saga over 60 d | none |
| 6 | Ladder of rungs that rolls | Parlor "ladder"; Boardy Open Market A | **Label only** | the classifier emits `progression`; the ladder, roll-up and ladder invariant are in the sheet, not in code | Boardy build order 2 |
| 7 | Saga: acts plus persistence | Parlor "sagas"; Boardy Open Market B | **Label only** | the classifier emits `saga`; acts, dormancy and death declaration are unbuilt | after row 6 |
| 8 | Conditional / combinatorial | Gnosis CTF, Metaculus pairs, Hanson | **Partial** | Paseome: `paseome.ts`, `GET /api/v1/paseome/frontier`, the 3D graph; demo data, no persistence | the existing Paseome persistence item |
| 9 | Parlay / combos | Kalshi combos; Parlor "parlay" | **Missing** | 0 files | after S7, with a correlation cap |
| 10 | In-play / live decision points | SEGG and E1 (research); Parlor anticipation timers | **Missing** | 0 files; the CIRO rule (legs 45 to 90 d, never under 30) rules it out on real money | free-play only until a ruling |
| 11 | Mention / post markets | listed on the large venues ‹not re-checked›; Truth API (research) | **Missing** | 0 files | needs licensed data; after S13 |
| 12 | Poll, free-response, bounty | Manifold ‹not re-checked› | **Missing** | S13 is a metric forecast, not a poll | free-play engagement surface |
| 13 | Meta and reputation markets | System State section 8 | **Prose only** | Z-Liar already scores a subject | fold into Z-Liar |
| 14 | Perpetual families: Scandal Velocity, Z-Liar, Gossip-Cop, Epiphanies, Five Faces, Zeitgeist | Kalshi perps (2026-05-29), HIP-4, Azuro attention indexes | **Partial** | six `OMPerp` values, `perp-family-markets.ts`; positions with no maker book and no sell path (M6) | S5 and S7 first |
| 15 | Spread / pair: VERSUS, Perceived vs Actual, Cohort dispersion | pairs trading | **Spec and validator** | `spread-market.ts`; hard holds 1 to 3 | S10 |
| 16 | Claim score (Z-Liar) | native | **Partial** | `zliar` type, band ladder; the claim registry exists only in the sheet | Boardy order 3 |
| 17 | Persistence of belief (our "conviction") | native | **Partial** | `CLASS_OF_TYPE`: zliar and epiphany are the conviction class | as row 14 |
| 18 | Open conviction market authored by creators | native | **Built** (demo) | `open-markets.ts`, `/open-markets`, the Paseome desk | persistence |
| 19 | **Productive conviction market** (fund what should be built) | Outlier Ventures paper, March 2026 | **Missing** | in no code and no sheet; System State section 13 frames a synthesis only | D4: bridge or leave |
| 20 | Conviction voting, quadratic funding | 1Hive-style, Gitcoin-style | **Maths only** | `quadraticMatch`; `conviction-charts.tsx` simulates accrual | soft parameters only |
| 21 | Futarchy / decision markets | Hanson; MetaDAO-style | **Mock** | `futarchy-board.tsx` has two mock proposals; governance may tune soft parameters only | after beta |
| 22 | Hedge overlay (Shield) | n/a | **Built** (maths) | loss mitigation, never insurance | none |
| 23 | PvP, tournaments, duels, Chaos | the infographic's "six formats" | **Not market types** | `tournament-arena.tsx` (Cull PvP); the Chaos meter is an index | relabel or build |

**Findings.** (1) The code has **eight** types (`MARKET_TYPES`); Boardy's sheet has six families and asks whether Zeitgeist and Five Faces are types or surfaces (his ratification 4); register row 3 stays open until the founder names the list (D1). (2) **Over/Under is advertised and has no app path**, and two of the infographic's six formats (PvP, Chaos) are a game and an index, not markets. (3) Multi-outcome exists in the engine and is blocked twice: the creation path writes Yes / No, and the compliance sheet sanctions only two non-binary structures. (4) **"Conviction" has two meanings.** Ours is persistence of a belief; the Outlier Ventures paper (the source of the term in the industry, and an investor in this raise) means *funding what should be built*, with curators, sponsors, contributors, verifiers, milestone-gated capital and a participation token. The platform has no module for the second and the decks use the first under the same word. (5) Parlay, in-play, mention, poll and bracket formats appear nowhere in the 2026 canon; the December 2025 Parlor scope listed parlay, ladder, time-based and scale, and they were never carried over. (6) Governance conviction is a mock; quadratic maths is real. (7) **Resolution is a winning index, not a payout vector.** `ResolutionState.outcome` is `"YES" | "NO" | null`, and a market nobody decided is cancelled for a refund. The founder's own Conditional Tokens skill (`My-Claude`) states the standard: a payout is a numerator vector, where `[1,0]` is a win, `[1,1]` a void settled 50/50 and `[3,1]` a scalar split, and a full set of outcomes is always redeemable, which is what pins prices to sum to 1. As built, multi-outcome, Over/Under bands, ranges, ties and a partial void cannot be represented without a rewrite of S8; do it once, in the kernel.

#### What the 90-day research changes (Boardy, 2026-10-11; public sources 2026-07-13 to 2026-10-11; company statements are claims, not proof)

| # | Takeaway | Platform change | Lands in |
|---|---|---|---|
| R1 | The evidence is stronger for **behavioural analytics** than for psychographics; no public ask for a psychographic or machine-learning layer for an entertainment conviction market | Build three data products apart, each with its own consent and documentation: market probabilities, social sentiment, aggregated behavioural signals. **No individual-level psychographic inference.** No app, deck or site surface uses "psychographic", "intelligence layer" or "prophit" (searched); the exposure is the Drive *System State v2* section 6 only | S19-6 |
| R2 | Optimove and Plaee (2026-09-24): operators want a regulated route, behaviour joined to one customer record, a white-label stack | **Partner mode:** tenant configuration, embeddable cards and the same public API the web app uses; geofence per market type; ask which market types and regions an operator supports before any pilot | S19-7 |
| R3 | SEGG and E1 (2026-07-16): predictions inside a live event, with QR entry, broadcast and several decision points a weekend | **Event Night:** time-boxed acts under one live event, QR or second-screen entry, a shared leaderboard; built from Saga acts; **free-play only** (the 30-day floor) | S19-5 |
| R4 | Truth Social's licensed post feed (2026-07-16): real-time posts sold as market information; the feed is posts, not sentiment | A **licensed-data register** and a per-market resolver whitelist; treat feeds as sources, not partners; data-rights diligence before any post-based market | S13b, S19-6 |
| R5 | Eventual and Polymarket (2026-07-28): market prices become stories; traders as an expert class | A shareable probability card and embed; a weekly saga recap from the satire engine; **public calibration** for traders and creators (Brier and log score are already tracked in `bayesian-conviction.ts`) | S19-5 |
| R6 | ROLR closed beta (2026-09-15): measured onboarding, trading, payments, compliance, support, performance | Instrument the same six stages in our beta; time to first market is the headline number (the web2 table's first row) | S14, S19 |
| R7 | Robinhood (2026-09-21): crypto event contracts a disproportionate share, sports to become a minority | Keep Crypto and Finance as a culture-adjacent rail (founders, token narratives, Z-Liar on roadmap promises); do not position on sports | S19-1 |
| R8 | Reuters (2026-09-28): expansion into individual-company outcomes, regulatory alarm; Pew (2026-09-23): volume doubled May to July, mostly sports | A **`regulatory_class`** on every market (entertainment engagement or event contract) and a refusal rule for individual-company outcomes. Boardy's sheet carries "a CEO's guidance confidence vs the stock's realised drift" (VERSUS) and "forward guidance vs what the numbers showed" (Z-Liar): **strike or counsel-clear** | S19-3 |
| R9 | Method caveat: public sources only; nothing proprietary in a first contact | Decks and outreach say "signal", not "demand"; no token economics or mechanics in a first note | copy |

#### The web2 experience, item by item (design proposals, not results)

| Topic | Current state | Gap | Concrete change |
|---|---|---|---|
| First run | A visitor is redirected to `/beta` (`proxy.ts`); `/` goes to `/preview`; entry is an invite code, a request, a guest pass, or wallet sign-in (`lib/siwe-client.ts` asks `eth_requestAccounts` then `personal_sign`). **Time to first market, taps and signatures: not measured** (needs a real run behind the gate). | Entry needs a pass; the wallet path asks for a connection and a signature before there is a reason to play. | Free-play first with no signature; ask for a wallet only at the first real-money action, with one sentence of reason. Targets: 2 taps to a market, 5 to a first position, 0 signatures before it. Record a scripted run in MASTER. |
| State | `app/loading.tsx`, `error.tsx` and `global-error.tsx` exist; the error page shows a reference code in production and the message only in development. 0 files use `Suspense`; 0 use `useOptimistic` (so nothing pretends a write succeeded). Per-surface states for the book were **not audited**. | No shared pattern for a pending book write. | One contract: `idle → pending(request id) → confirmed or failed(reason)`. Pending stays until the server's ledger entry returns; the button shows "Placing…". Test: cut the network mid-write, see "failed" with a retry and an unchanged balance. |
| Failure | Routes return a raw `error.message` on 500s (S18 item 20). What the UI shows when `sellQuote` returns null or the book is thin: **not read**. | Raw text can reach a player; no stated message for a thin book. | Six plain messages with one retry each ("Price moved, try again", "This market can't take that much; try {max}", "Not enough credits", "We couldn't place that. You weren't charged."). The detail goes to the log. Show the maximum size and the price impact before confirm. |
| Motion and feedback | `prefers-reduced-motion` in 22 files; `tabular-nums` in only 4; 165 `.toFixed(` calls and 25 files using `Intl`/`toLocaleString`, so number formatting is ad hoc. | No one formatter; numbers can jitter. | One module (`formatPrice`, `formatDelta`, `formatMoney`), `tabular-nums` on every changing number. Price: tween 250 ms ease-out; colour flash 400 ms, never the only signal (arrow and sign too). Conviction bar: spring, at most 300 ms. Settlement: a 600 ms card flip that holds the final number. Reduced motion: instant swap plus a 1 s outline. |
| Copy | Protocol words appear in the consumer files checked: wallet (21 files), on-chain (10), mint (10), LMSR / logit / GARCH (13), SIWE (3), Arbitrum (2), gas (2). Some are deck or diagnostic surfaces. | Players meet protocol vocabulary. | A vocabulary table (wallet → account, mint → get, on-chain → drop, LMSR/GARCH → "price engine" or nothing, SIWE → sign in) and a gate that fails on banned words in consumer routes, with an allow-list for the advanced views. |
| Performance | **Measured** (production build `6e59006`, from this machine, no browser): `/beta` first byte 0.39–0.50 s warm, 1.99 s on the first request; HTML 18 KB; 16 JS and CSS files, about 258 KB transferred. **Not measured:** FCP, LCP, INP. Targets: FCP ≤ 1.8 s, LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 on a mid-range phone on 4G (Google's "good" thresholds, adopted as targets). | What blows them is derived from the code, not measured: 132 of 139 component files are client components; `next/dynamic` in 3 files; `next/font` in none; no `Suspense`; the largest client files are 1,965, 1,285 and 783 lines. | Server-render the static shells, load charts and the 3D scene below the fold, `next/font`, a CI bundle budget on the landing route (JS ≤ 150 KB compressed), and a real-device run for the field numbers. |
| Accessibility and mobile | 390 px layout, tap targets and contrast **not verified** (no browser run). 17 `focus-visible` against 254 `aria-` (S14 baseline). | Unknown at 390 px. | A 390×844 pass of the six core screens with screenshots, 44×44 minimum tap targets, contrast ≥ 4.5:1, an automated axe scan and a keyboard-only run; fix list recorded here. |
| Creator path | `components/market-factory.tsx` posts to `POST /api/v1/markets`, which reads `creatorWallet` from the request body (CF3). **After the Supabase cutover this route fails** (S4: migration 0027 requires a resolution spec). Creator earnings exist per §1 ‹screen not read›. | A creator cannot create on Supabase; earnings are not shown where a creator looks. | Three steps (headline, question and close time, publish) with a default resolution spec chosen by the app, not asked; an earnings strip on the creator's profile ("You earned X this week from Y markets", the rung, the next unlock). |

**What I could not verify.** The decks outside this repo; the logged-in screens; field performance; the live site today; the contents of the tests; the Kotlin and Python engines beyond their file counts; the cap table; and the registered entity.

#### S0 — Founder unblock (≈1 hour of clicks, ∥ every agent sprint)

Nothing here can be done by an agent; each unblocks a named sprint.
1. **Admin sign-in.** Run `node C:\Users\nicholasjmcleod\mdc-raw\set-vercel-env.js` (the Windows quoting bug is fixed), then ask an agent to redeploy by Git source and check `/api/admin/session` answers 401, not 503. ‹verify› whether it also sets `REGISTRAR_TOKEN`. *(TD4, §4.)*
2. **Supabase cutover inputs.** `supabase login`; `DB_URL_POOLED`, `DB_URL_SESSION` and the CA file for `vercel-db-env.mjs`. Preview first, then production with `--i-understand-this-is-production`. Compare row counts before Neon goes; retire Neon only after a healthy week. *(Gates S4.)*
3. **Merge** what agents open (agents are refused), and **say "deploy to production"** when ready; do not deploy code that needs 0027–0029 while production is on Neon.
4. **Decide** (one line each; gates in brackets): ledger kind for sell proceeds, a dedicated `sale` kind (recommended, migration 0029) or reuse `refund` [S5] · VIP ladder order and whether the last two rungs swap [S11, S14] · Market+ as "coming soon" or Create under that name [S14] · which perp meter does nothing [S14] · Golden Ticket: is a purchased ticket the seat, or must it convert; floor 28.8% or 28% [S15] · retire the 60% Shield rung [S15] · who pays an auction clearing price a winner cannot cover (T1 2c) [S6] · one bridge number for the ask · where MADConv's exponents sum to 4.70, and π and the satire term [S3] · `config-drift-checker`: adopt, port or drop [S15] · public share cards [S14] · what a second account costs, or a per-person key [S7].
5. **Supply, one sentence:** is the sale 270 million (above the cap, so the cap or the contract must change), or is 224,573,096 the limit? Either answer ends the contradiction; **hard hold 4** waits on it.
6. **Vercel and GitHub.** Find why `main` shows "Account is blocked"; delete the four stale projects in team `madgambit` and seven stale GitHub environments (TD11); add `VERCEL_TOKEN`; protect `main` (require Verify and Unit tests, never Vercel); enable non-provider secret patterns; delete the 31 merged branches; rotate or remove the restored guest pair, one login per investor. *(§3, §4.)*
7. **Delete `MADGambit-Official-MMP`** (`gh auth refresh -h github.com -s delete_repo`, or Settings → Danger Zone); its 8 open PRs go with it.
8. **Approve the ≈2 GB `ollama pull qwen2.5:3b`** so CF11 can finish.
9. **Outside the repo, still open from the threads:** the Google-to-Zoho mail move (IMAP migration, or Takeout if IMAP is off); BIMI `default._bimi` TXT on both domains, DKIM in Zoho first, then DMARC `pct=100` (Gmail shows no logo without a certificate; a CMC is the cheaper one); upload the perspective-shift v2 zip to Cowork; the local tooling threads (the ClaudeHelp gateway that "always fails"; which, if any, third NIM model to add; the Kimi build that never finished and left no image in Podman; the OpenClaw setup, not started).
10. **Housekeeping, by you or with approval.** `C:\Users\nicholasjmcleod\mdc-raw` (46 MB): keep `set-vercel-env.js`, `make-admin-cred.js`, `switch-to-supabase.mjs`, `supabase-ca.pem`, `sweep-pass.txt` (yours to keep or delete); the rest can go. Empty worktrees under `C:\mdc\mpp\.claude\worktrees`: `a-parity`, `a-mmci`, `a-sellwire`, and the stray `$n` folder (remove its `node_modules` link with `cmd /c rmdir` first, never a recursive delete); older ones once their PRs merged.
11. **Branches: one codebase on `main`** (measured 2026-11-16; 66 branches besides `main`). **49 held nothing `main` lacked** (each *contained*, or its tip the head of a merged PR) and **were deleted on 2026-11-16 on the founder's go-ahead**, each re-verified immediately beforehand and deleted only if its tip was unchanged. They were: `claude/{admin-route-cron-fix, admin-suite-followup, backend-resolution-spec, backend-resolution-store, bimi-logo, cf2-followup, cf4-cf5-t1cf, cf4-cf5-wiring, cf6-roast-injection, ci-database, closeout-tidy-d9c5d2, consolidate-production, deeper-red, fix-186-review-findings, fix-base-node24-cron-deps, fix-lucide-1x-twitter-icon, fold-official-mmp, gate-integrity, gates-known-dark, harden-default-branch, hub-classic-glass, infra-sync-supabase, master-fold-closeout-items, master-vercel-check, nim-concierge, nim-omni-fallback, one-hub-merge, paseome-thread-closeout, pdf-hub-changes, perspective-shift-v2, platform-gates, platform-gates-main, probe-route-sweep, remediation, sell-path, t1-3-ledger-guard, t1-3-ledger-guard-v2, t1-clear-targeting, tech-debt-register, tge-comparables-fc9af3, ui-fixes, unified-theme, vercel-enhancements, versus-gate, vip-seat-golden-ticket}`, `dependabot/npm_and_yarn/verify/{framer-motion-14.8.0, lucide-react-1.65.0, vite-8.3.5}`, `reconcile/the-mdc-into-main`. GitHub keeps every PR's head at `refs/pull/N/head`, so a deleted branch that had a PR stays recoverable; the three that never had one are recorded here by tip: `claude/cf4-cf5-wiring` `6ce47b45f`, `claude/gate-integrity` `1bcea243c`, `claude/platform-gates` `6d35c1921`. Recover one from its PR head or the tip recorded here. **Left after the deletion: 18 branches** (`main`, `claude/a-parity`, `brand/symbols-full-set`, the six Dependabot branches, and the nine below that still need a decision). **Keep for now:** the six open Dependabot PRs #228–#233. **Decide:** `brand/symbols-full-set` is real work no PR carried (11 brand symbols, 0 deleted lines); a PR was opened for it. `The-MDC` (the old default) is superseded: its seven commits are Dependabot bumps that reached `main` through #195, except #197, which #232 re-proposes on `main`. `claude/platform-completion` (NIM concierge, satire on NIM, Octavian voice) is superseded: every file it touched exists on `main` in a newer form ‹verify visually›. `claude/cf4-cf5-v2`, `claude/ci-database-probe`, `claude/combined-probe` are closed PRs and throwaway probes. `claude/admin-suite`, `claude/cf-pin-tests`, `claude/t1-2b-auction-deposit`, `claude/token-sale-270m` have commits after their merged PR; by title each matches a squash-merged PR already on `main` (#189/#190, #203, #200, #205) ‹verify: matched by title and file, not diffed line by line›. `claude/a-parity` is this plan's branch; delete it after it merges. **Other repositories:** `MADGambit-Official-MMP` is retired but not yet deleted (item 7); its `main` carries nothing newer than 2026-11-09 and its open branches are Dependabot copies plus `claude/absorb-prototypes`, `claude/audit-plan-and-madgambit-io` and `claude/nim-concierge`. `MAD-Gambit-Site` (private; the site, the BIMI logo, a Vercel deploy workflow; last push 2026-11-10) and `huggingface-chat-ui` (a private fork whose last upstream commit is 2026-04) are separate repos whose fate is the founder's call; ‹verify› nothing in `MAD-Gambit-Site` is newer than the `site/` folded in by #209.

12. ~~**Approve or amend the discrepancy register**~~ **Approved 2026-11-17; applied where fully specified** (list below the register). The rest is being decided one item at a time. Rows 3, 4, 7 and 11 need facts only you hold (the exec brief, one revenue model, the entity, the alpha wording); row 8's names and titles need the cap table. Also decide the three guardrail conflicts under the build-order table (Shield band, staking APYs, MADConv exponents).

#### The engineering sprints

**S1 — Truth pass (0.5d, done in this PR).** Strike CF6 (merged in #204), mark G10 done (#212), correct the two §1 rows that still said #152 and #169 were unmerged. **Still to do:** record #207–#227 in PART I, strike the stale T1 text once S5 lands, add a "last verified" date to this workstream each time it moves. Exit: `lib/platform-gates.test.ts` green.

**S2 — Parity fixtures and the `master-maths` job (≈2d; ∥ S3). Moved 2026-11-17: this is half of M0, now the first maths sprint.** *(Boardy Phase 0; scan item 4.)*
- Name the authoritative engine (TypeScript) and demote Kotlin and Python to an oracle, or delete them.
- Golden values from the TypeScript engine: `garchSigma`, LMSR price and cost, `quote`, `sellQuote`, `calculateBookPrice`, `distribute`. A changed formula fails a fixture.
- A Python comparison in `master-maths/` that records divergences as strict xfail (it still hard-clamps).
- A workflow: pytest for the FastAPI service, a Gradle compile job; remove `master-maths` from `check-gates` known-dark only when covered. Same for `contracts/madhat-core` (`MADxToken.sol` is covered by no workflow).
- Exit: changing one constant in `gambit-game-math.ts` fails a named fixture; the dark-code list shrinks by two.

**S3 — The validation harness (≈3d; ∥ S2). The other half of M0 (new invariant stubs are listed there).** *(Boardy Phases 0.5 and 0.5b.)* Failing stubs first; a stub that fails because the feature is missing is the correct first state.
- Invariants as assertions: price path-independent; one live ticket per position; total outflow ≤ inflow + capitalised reserve; the σ mapping continuous and monotone; MADConv homogeneous (**fails today, by design**; needs the founder's file or section for the 4.70).
- Sim A (drainer): drains DL-LMSR liquidity from a funded account on a thin book; passes when LP loss stays inside the bound the regret equivalence predicts, for the full range of `b`.
- Sim B (spike manufacturer): sits on the σ bound; passes when the sweep shows continuity, monotonicity and no flat region.
- Sim E (pair manipulator): moves one leg of a cointegrated pair.
- Per-family extensions and the **combination layer**: two positions on different families assembled into one risk-free combination. This is the layer that catches the next `userMultiplier^2.23`.
- Exit: every stub exists, fails for the stated reason, and is wired into CI so a green run means it executed (assert N tests ran).

**S4 — Supabase cutover (≈1d agent, after S0 item 2).** Dry-run `neon-to-supabase.mjs`, then `--apply`; `vercel-db-env.mjs --dry-run`; Preview first. Exit: `/api/v1/health/db` ok on a preview, `schema:verify` reports N/N, `database.yml` green, and the **same** schema on both sides. Then apply 0028 and 0029 to production; production only on the go-ahead. Then TD3's legacy readers and TD13's foreign keys. **Two findings from 2026-11-16 that the cutover must not skip.** (1) **New markets would fail on Supabase.** `POST /api/v1/markets` → `createMarket` (`lib/markets.ts:113`) inserts a market with no resolution spec, and 0027's `markets_resolution_guard` trigger raises "a market needs a resolution spec before it can exist". Existing rows were marked `legacy_no_spec` by 0027, so only new creation breaks, and only after the cutover. Either route creation through `createMarketWithSpec` (`lib/resolution-store.ts`) with a default spec, which is a product call (what resolution does a creator-made market get?), or make the route refuse until S8. Decide before step 2 of S0. (2) **Vercel is half connected.** Production already carries the Supabase API variables (`SUPABASE_URL`, the anon, publishable, service-role and secret keys, the JWT secret; set about five days ago), but `DATABASE_URL`, `DATABASE_URL_UNPOOLED` and `POSTGRES_URL` are still the 72-day-old legacy secrets on Production and Preview, and `DATABASE_CA_CERT` and `DB_POOL_MAX` are absent. So the Supabase API is wired and the app's own database is not; Preview still writes to Production's database. The Supabase CLI on the founder's machine is logged in and sees the project (`znsnbisfcxaafkayhalx`, us-east-1, healthy), but cannot read or write the database without its password, which only the founder holds.

**S5 — The exit path (≈3d; after S3, S4 and the `sale` decision).** *(Scan items 2 and 3; Boardy Phase 2; the biggest single build.)*
- Migration 0029: ledger kind `sale` (or the decision's other answer); `creditSaleWithin` in `madx-web2.ts`.
- `sellShares` store mirroring `fill()`: lock the book row; holding = `bets.shares` − `book_exits.shares`; sale at α = min(now, entry); credit; update book and prices.
- `POST /api/v1/markets/[id]/sell`, **503 unless `SELL_PATH_ENABLED=1`**; register the entrypoint and pin the route in `check-route-guards.mjs`.
- UI: show the loss and the price impact **before** confirm; a trader can lose money on the way out and must see it first.
- Only then `lockedPrice` becomes a record, and `faces/exit` stops presenting a payout it does not make. The reserve backstop stays unbuilt until a reserve is funded.
- Exit (Boardy): open N positions, exit a fraction, assert system net value = rake − payouts and that no path pays what the entries did not fund. **If the only way it passes is a reserve injection, call it a capitalised obligation in the deck, not a market.** Keep the 4,000-case never-profits property.

**S6 — Close the ledger gaps (≈2d; after S5).** `POST /api/v1/bets` debits through `fill()` or is retired; T1 2c (auction clearing price) per the decision; CF1 treasury account (migration extending the `madx_ledger` `kind` CHECK); CF3 settle-escalation siblings (succession, auction, `shield/opt-in`, `tournament/match`, `markets` `creatorWallet`); watch the first real auction clear. Exit: `KNOWN_LEDGER_FREE` holds only the compute-only routes.

**S7 — Wire the exposure gate (≈2d; after S4 and S5).** *(Boardy Phase 3; scan item 2.8.)* A positions table keyed by subject; `FOR UPDATE` on the subject row inside `fill()` and the sell path; caps server-side. Rules 1 and 3 need a per-person key, not a per-account one: decide the identity cost first (S0 item 4). Express the gate in **tail dependence**, not Pearson correlation. Exit: Sim E passes; the combination layer assembles no risk-free position across families, cohorts or legs; every rule mutation-checked.

**S8 — Wire resolution (≈2d; after S4).** A route and a daily sweep; `fill()` closes trading at `closes_at`; void returns stakes; `resolved` and `cancelled` are final. Exit on real Postgres (`database.yml`): resolve twice, a trade into a closed market is refused, a void refunds exactly what was staked.

**S9 — Measurement and proofs (≈4d; ∥ from S3 on, blocks nothing).** *(Maths upgrade parts 1.3, 2.1–2.8.)* Diagnostics, not gates, each validated on synthetic data with a known answer and its recovery error reported; an estimator that swings by a factor of two when the aggregation window changes is noise with a label.
- Kyle's λ per cohort (small-sample bias, window sensitivity) · Hawkes branching ratio per cohort (stability threshold, depth dependence) · EVT / Hill tail index (**if it is below 2, variance does not exist and every variance-based control is void**) · tail dependence across legs and cohorts.
- 2.1 remainder: prove price = gradient of cost over the **whole** state space, state worst-case loss `b·ln n` in the real parameters, check settlement against the cost function; choosing log or Brier is a design call · 2.2 the Bregman family, a document naming the convex potential per market type and listing types outside it · 2.3 regret equivalence and the parameter region where subsidy is unbounded · 2.7 the no-trade argument, one stated reason to trade per market type · the funding-rate footnote (make the proportional controller PI).

**S10 — The spread family opens (≈4d; after S3, S7, S9; hard holds 1–3). This is M7; the founder's item-7 specification is under M7 and takes precedence over the summary below.** *(Boardy Phases 5 and 8.)* **Data first:** historical pairs where belief and record disagree, and a test that no cohort is reliably wrong (else the market is a tax on that cohort and a subsidy out of the rake to the informed). Then VERSUS with **pluggable legs**: `S = logit(p_A) − logit(p_B)`, DL-LMSR on the spread, an EWMA anchor, funding `κ(S − S̄)`, the Engle–Granger cointegration refusal, the hard pairing gate, plus the Z-Liar fix. Cohort dispersion falls out as VERSUS with cohorts: three cohorts at most, separately funded books, published parameters. Exit: Sim E and the refusal both fire, and a non-cointegrated pair **refuses to open**; the refusal is the feature.

**S11 — Seasons and progression (≈4d; after S10).** *(Boardy Phases 5.5 and 6.)* Write the concrete loops **before** the phase (it has been described by outcome, never by loop). Season as a first-class object; **boundary = CARRY** with a stamped snapshot (positions are never force-closed at a season edge); the leaderboard pays on the season rule, not lifetime balance; every reward traces to a named line in the revenue engine, with an explicit priority order against the 8.88% staking share. The UI says nothing is distributed in a zero-revenue period. Exit: a simulated crossing where a position opened in season N is open in N+1, the snapshot is reproducible, N's board does not move when N+1 trades; and the loop cannot out-pay its line over a season.

**S12 — Agents and copy-trade (≈3d; after S7).** *(Boardy Phase 7.)* Today they are demonstrable, not live. Every agent-originated position passes the same gate, exposure check and ticket guard **in the store, not the handler** (an agent is a second call path, and a second call path is how a handler-level check is bypassed). Exit: a test that calls the store directly and is refused.

**S13 — The UGC open market.** *(Boardy's UGC spec; a market that forecasts a post's numbers, resolved by the platform's own figures.)*
- **S13a, schema only (≈1d, can start now):** an immutable submission record (target metric, threshold, window, source, a content hash or platform id captured at submission); any change is a **new** submission. Submitter and trader are separate accounts, by constraint. Nothing trades before the URL is live (the platform timestamp is the reference). Exit: a test per immutability rule.
- **S13b, resolver and market (after S7, S8, S10; Phase 9):** returns met, not met, or void with a reason; prefers a platform API over a public page over nothing; **never** accepts a submitter-supplied screenshot; defines deleted, private and missing-metric explicitly. Two legs kept separate: the **outcome leg** (pays) and the **read leg** (records whether early conviction forecast the outcome; pays nothing at first). Fraud: resolve on more than one metric, require an audience threshold and an organic-share signal, and cap payout per submission below the cost of faking it. A first-hours position cap in place of policing draft viewers. Same 1.88% rake.
- Unverified inputs: the 15,000 sign-ups the audience threshold is to be tuned against (Boardy's figure), and the platforms' terms (Absent, above).

**S14 — UX and UI (≈4d; ∥ from S5 on).** The third principle. Baseline measured below. Steps: `next/font` and `next/dynamic` code splitting (93 components, ≈19,455 lines, still ship eagerly) with LCP and CLS measured **before and after in a real browser** (nothing in CI measures it); focus rings and keyboard paths on every money action; `useOptimistic` on mutations; one decision per screen on the trader surface; the loss-on-exit display (S5); the raw-hex scrub; the founder's four UI decisions (S0 item 4); an `aria` and contrast pass; check the 28 components that carry DEMO or placeholder text so none reads as live. Exit: a keyboard-only run through sign-in → buy → sell, an automated accessibility scan with zero serious findings, and the before and after numbers recorded here.

**S15 — Carried backlog (scheduled, not restated; rows unchanged elsewhere).** T1 2c · CF3, CF5 (`sentiment-equalizer`, a product call), CF9, CF10, CF11 · Golden Ticket and the 60% seat gate · retire the 60% Shield rung · the creator ladder on-chain · Paseome to a tradeable book (persistence, refund ledger, artefact gate, oracle) · Workstream D (`madgambit.io`) and E · G7, G8, G9 (migration checksums) · TD5–TD8, TD10, TD12, TD13 · CSP to enforced · Lint blocking · ERC-4337 · VRF Sepolia · B1-rest, B2 · the Gradle gate and `master-maths` (S2) · `config-drift-checker` (decision) · the 14-section audit (only Section 1 done) · stale branches and worktrees.

**S16 — Final-stage build and the repeat audit.** After S5–S12 land: re-run this pass and the code and UI audit with the **same** measurements (baseline below) and the same nine perspectives, now with the wiring in place; add the new cells (UGC, seasons, agents), and run the 20-item security checklist (S18) with the same counts. Run the parity fixtures, Sims A, B and E, the combination layer and the UI measurements on a **preview built from `main`**, not on a branch. Exit: every Harmonic finding above is closed or explicitly reclassified, the deltas against the baseline are written here, and the supply sentence is in every deck.

**S17 — Containers (added 2026-11-16; written, not run locally).** Already there: `verify/Dockerfile` (Node 24, standalone output, non-root, a `HEALTHCHECK` on `/api/health`, which the bot guard keeps open for every user agent) and `verify/DEPLOY.md`. Nothing built it, so it could have rotted unseen. Added: a `migrate` target in the Dockerfile (the builder stage, one-shot `node scripts/migrate.mjs`), `verify/docker-compose.yml` (`web`; `migrate` under profile `tools`; a throwaway pgvector `db` under profile `local`), and `.github/workflows/container.yml` (builds both images, boots the runtime image, probes `/api/health`, validates the compose file; no push, no secrets). **Limits, stated:** the author's machine has no Docker, so CI is the first run; the compose `db` serves the scripts only, because `lib/db.ts` requires verified TLS and a plain local Postgres has none (a local switch is a security call and was not made); and the repo stays **one app in `verify/`**, not a monorepo split. Vercel's root directory, the 136 routes and the 84 test files all assume that layout, and a restructure I cannot run the tests against would be a rewrite wearing a refactor's name. The modular seams that already exist: `lib/` (pure engine), `app/api/v1/*` (routes), `sql/` (migrations), `scripts/` (operations), `contracts/`, `master-maths/`, `site/`, `datahouse/`, `tools/`. Exit: `container.yml` green on the PR that added it.

**S18 — The 20-item security checklist (≈3d; ∥ from the start; added 2026-11-16).** Source: the founder's screenshot of a "20 security checklist to unslop vibe coded applications". Only the 20 titles were visible (the full guide was not attached), so each row below is my reading of its title, measured against `main` @ `020b69d` by search and by reading the hits, **not by running the app**. This extends the 8-point list in `.claude/rules/common-security.md`. Each item ends as a **test, a gate, or an explicit N/A with a reason**. Status: ✅ held · 🟡 partial · 🔴 gap.

| # | Item | Measured 2026-11-16 | | Next step |
|---|---|---|---|---|
| 1 | SQL injection | Queries are parameterised. 4 template-literal queries interpolate: `admin/beta` (ORDER BY) and `admin/insights` (a column) take fixed literals chosen in code; `lib/market-book.ts` and `lib/nonce-store.ts` interpolate constants. | ✅ | A gate that fails on `query(` with `${` of a non-constant. |
| 2 | Prompt injection | The roast prompt is hardened (#204); the concierge has `madhatr-guard`. ‹verify›: `octavian/quip`, `satire-engine`, `agents/*`; UGC captions (S13) and agent tool-calling (S12) are new surface. | 🟡 | Delimit untrusted text, give no tools to untrusted input, one hostile-fixture test per LLM route. |
| 3 | RLS policies | Supabase: RLS on, no policies, API roles revoked (0026). **Neon has none**; it is safe only because the app role is the sole path in. | 🟡 | S4 exit: the anon key reads nothing on Supabase. |
| 4 | Mass assignment | 0 spreads of a request body in `app/`; fields are read one by one through `cleanInput`. Pattern search only. | ✅ | Schema validation (item 19) makes it structural. |
| 5 | Privilege escalation | Authority taken from the body (CF3): `zeitgeist/succession`, `auction`, `shield/opt-in` (whale flag), `tournament/match` (tier, rank), `markets` (`creatorWallet`). G7 (per-handler auth) is open. | 🔴 | S6: derive authority from the session, never the body. |
| 6 | Open redirects | `/beta` accepts a `next` that starts with `/` and not `//`; a backslash form (`/\host`) may slip past in browsers that read `\` as `/` ‹verify in a browser›. Admin sign-in defers to the server ("admin destinations only"; ‹verify› the server enforces it). `proxy.ts` builds its redirect from the request path. | 🟡 | `new URL(next, origin)`, require same origin, and an allowlist of known paths. |
| 7 | Command injection | 0 uses of `child_process`, `exec` or `spawn` in `app/`, `lib/`, `components/` (the hits were regex `.exec` and a UI particle function). | ✅ | A gate that fails on a `child_process` import. |
| 8 | Audit logging | `logAudit` is called from 1 module (`lib/markets.ts`) against 135 routes; admin routes use their own `audit()`; the `$MADx` ledger is the money record. | 🟡 | Log every state change (market create, exit, resolution, admin action, auth failure) with actor and request id, append-only like the 0027 tables. |
| 9 | Hardcoded secrets | A pattern scan of tracked files found none (one test fixture). `secret-scan.yml` (TruffleHog) runs. The old guest pairs are in git history and treated as burned. | 🟡 | Rotate or remove the restored guest pair; the non-provider-patterns switch is the founder's (S0 item 6). |
| 10 | Weak hashing | No MD5 or SHA-1. Admin passwords use scrypt. Invite codes use SHA-256 with a fixed prefix: fine for random high-entropy codes, wrong for anything a person chooses. | ✅ | A gate on `md5` and `sha1`. |
| 11 | Slop squatting | 36 direct dependencies, all present on the npm registry (oldest 2010, newest `tw-animate-css`, Mar 2025); 0 lock entries off the registry, 0 without an integrity hash; one alias (`typescript6` → `npm:typescript`). Proves existence and age, **not** that each is the package intended. | ✅ | Rule: no dependency is added without a registry check (age, downloads, repository) written in the PR. |
| 12 | Dependency CVEs | `npm audit` on the lockfile: 13 (9 moderate, 4 high, 0 critical). Production-only: 4 high (`@vercel/blob`, `@vercel/cli-config`, `@vercel/oidc`, and `zod`, a transitive). Open Dependabot alerts: 2 (1 high, 1 medium). | 🔴 | **Root cause found 2026-11-16:** `@vercel/blob` → `@vercel/oidc` → `@vercel/cli-config@0.3.1` pins `zod@4.1.11` exactly, so no Dependabot bump can clear it (the fixed `@vercel/cli-config@0.4.0` is only reachable through `@vercel/oidc` 4.x, a major `@vercel/blob` does not accept). Fix: an `overrides` entry for `zod` under `@vercel/cli-config` with a regenerated lockfile. Reach is low (it validates local CLI config, not user input). The `minimatch` medium is dev-only (the ESLint toolchain): tolerate or dismiss with that reason. Then fail CI on a new high in a production dependency. |
| 13 | SRI hashes | 0 external `<script src>`. The three static pitch pages load Google Fonts CSS with no `integrity` (it cannot carry one: the CSS varies per browser). | 🟡 | Self-host the fonts (`next/font`, S14); SRI on any future third-party script. |
| 14 | CSP headers | Enforced: `frame-ancestors`, `base-uri`, `object-src`, `form-action`. `script-src` and `style-src` are Report-Only; a report route exists. | 🟡 | Read the reports, then promote to enforced (a two-line change). |
| 15 | Clickjacking | `frame-ancestors 'none'` enforced, plus `X-Frame-Options: DENY` in `vercel.json`. | ✅ | Keep both in a header test. |
| 16 | Public bucket | Uploads use the private Blob store (`access: "private"`). The old `mad-gambit-blob` store is public and empty. Supabase Storage is unused (lockdown, 0 buckets). | 🟡 | Delete the empty public store; a test that no `put` uses public access. |
| 17 | Debug mode | `poweredByHeader: false`, `productionBrowserSourceMaps: false`, no debug flags in `app/` or `lib/`. Static read. | ✅ | On the next deploy, check the response headers and that a `.map` file 404s. |
| 18 | Token expiry | Sessions 8 h (`lib/session.ts`; admin 8 h with `sessionStillValid`), beta pass 7 days, SIWE nonces 5 min, invite codes expire; cookies httpOnly, SameSite, secure in production. | 🟡 | ‹verify› server-side revocation of `mg_session` and the beta pass; shorten the beta pass if it stands for investor access. |
| 19 | Insecure deserialization | No `eval`, `new Function` or YAML load. 16 `JSON.parse` calls. No schema validator is a direct dependency, so input checks are hand-written. | 🟡 | Schema-validate every route body. |
| 20 | Stack traces | 5 routes return a raw `error.message`: `concierge/chat:278`, `satire-engine:313`, `agents/scraper:151`, `agents/trader:128` (all 500s) and `paseome/frontier:78` (a deliberate 422). Error pages show only a digest. | 🔴 | A fixed message to the client, the detail to the log, and a test that a thrown database error never reaches a response. |

Steps: (1) the three reds, items 5 (with S6), 12 and 20; (2) five new `check-gates` rules, each proven to fail on a mutated copy like the others: interpolated non-constant SQL, `child_process`, `md5` / `sha1`, `access: "public"`, raw `error.message` in a response; (3) the yellows above; (4) re-run in S16. Exit: no red remains, and every item is a test, a gate, or an N/A with its reason.

**S19 — Market-type coverage, built as modules (added 2026-11-18; design and specs ≈5d; builds follow S3, S5 and S7, and the hard holds in S10 still apply).** *The founder's rules for everything added here: modular, containerised, **API'd**, **no single part able to take the platform down**, each family **preferably its own container**, and the 20-item list applied to all of it.*

*Skills used:* `perspective-shift` (below), `api-design`, `backend-patterns`. `security-review` failed to load (its setup command errored in this worktree), so the 20 items below use the founder's list and S18's measured table. Queued as step gates, not run: `solidity-audit-checklist` on `MADMarketFactory.sol` before Over/Under is wired, and `engineering:system-design` on the gateway.

**Structure rules (binding on every family).**
1. **One family, one manifest.** `lib/families/<id>/manifest.ts` (id, class, `regulatory_class`, horizon, resolver, pricing, gates, kill-switch name, API version) and a registry that replaces the 17-file fan-out measured today (`MARKET_TYPES` is read by 17 files in `lib`, `app` and `components`). A test fails when a `MARKET_TYPES` entry has no manifest, and when a family imports another family's folder: families talk only through the kernel.
2. **API first.** Each family exposes a versioned API (`/api/v1/...`, plural kebab-case resources, an `{error:{code,message,details}}` envelope, 201 with `Location`, 422 for a semantically invalid body, cursor pagination, `Retry-After` on 429, `Sunset` on deprecation) with an OpenAPI file generated from its zod schemas. **The web app, the partner embed and the agents all use that same API;** no in-process shortcut. Boardy's verb routes (`/versus/{pair, gate, open}`) are reshaped to resources (`/families/versus/markets`, `/markets/{id}/positions`, `/markets/{id}/settle`); the existing verb routes (`/perps/roll`, `/registrar/lapse`) stay until S16.
3. **Own container, preferably.** One image target per family (`docker build --target family`, `FAMILY=<id>` selecting its route group), a compose profile each, no shared writable volume. **Same codebase, one family per container, keeps ADR-008 intact** (`pg` Pool and Next Route Handlers; a Hono rewrite would need a new ADR, which the `backend-patterns` skill's stack would force). Trade-off, stated: the runtime is isolated but the **build is still shared**, so a type error anywhere still blocks every image. When the second family goes live, split families into workspace packages with their own builds. Workers (resolver sweeps, ingest, the claim registry) are separate containers from day one.
4. **Isolation.** Per family: its own DB role and schema, a pool budget, `statement_timeout`, a kill switch that **freezes new positions but never exits**, a gateway with timeouts, a retry budget, a circuit breaker and a "this module is resting" response (never a 500), and a UI `<FamilyBoundary>` so a throw in one card leaves the other modules on screen. Asynchronous work (resolution, ingest) goes through a queue or outbox, not a request.
5. **The kernel is the one part that cannot be isolated, so it is the smallest.** Book, fee split (`splitFee`), exposure gate, ledger and resolution are one container with the smallest surface and its own readiness check. **Resolution pays a payout vector** (numerators, as in Conditional Tokens), not a winning index, so a win, a void, a tie, an Over/Under, a bracket and a multi-outcome market are one primitive (finding 7; S8 is where it lands). **Kernel down means read-only** (browse, no new trades, exits queued), not an outage. Containers protect **availability**, not **solvency**: four families on one budget are one risk counted four times, so solvency stays with the per-subject exposure gate (S7).
6. **Idempotent keys and signed service tokens** between services (audience-bound, five minutes); a family's token cannot call another family's write route.

**Shared fate measured today** (read 2026-11-18; a static read, nothing run):

| Choke point | Today | If it fails | Fix |
|---|---|---|---|
| `proxy.ts` | its matcher covers every path except `_next/static` and `_next/image` | a bug there stops every route | keep it tiny; `/api/health` and static fail open; a test per branch |
| Database pool | one `pg` Pool per instance, `max` 5 (`DB_POOL_MAX`), **no `statement_timeout`**; 80 API files import it | one slow query holds connections for every route | a role, schema, pool budget and timeout per family; transaction pooler |
| Build and deploy | one Next app | a type error anywhere blocks every route (the July failed-deploys precedent, *Master Build v3.1*) | per-family images; contract tests at the boundary |
| Health | `/api/health` is liveness only; `/api/v1/health/db` is a public database check (`SELECT 1` on the pool, no timeout wrapper 2039verify203a) | nothing tells the gateway which module is sick | `/health/live` and `/health/ready` per family service, the database check through `callUpstream` |
| Rate limit | an in-memory `Map` per instance | resets on a cold start | a shared store, or at the gateway |
| Outbound calls | 9 files call `fetch`; 7 set a timeout; **no circuit breaker** in `lib` or `app` | a slow upstream ties up a function | one `callUpstream()` with timeout, retry budget and breaker |
| Kill switch | none per family; `admin/flags` exists ‹verify what it flips› | no quick stop | `FAMILY_<ID>_ENABLED` plus an admin flag, read at the gateway |
| Cron | 8 crons, each a route in the same app, on the same pool | a failing sweep competes with trading | resolution sweep and ingest as worker containers |
| UI | `app/error.tsx`, `global-error.tsx`, one component boundary | a throw takes its whole route | `<FamilyBoundary>` |

**The 20 items, applied to every module, API and container** (the first column is S18's number; each is a gate a family must pass before it opens):

| # | New surface the modules add | Gate |
|---|---|---|
| 1 | resolvers and metric-series ingest | the interpolation rule runs over `lib/families/**`; a family DB role has no DDL |
| 2 | claim ingestion (Z-Liar), act detection (Saga), UGC captions, roast copy | untrusted text delimited, no tools for it, one hostile fixture per LLM-touching family |
| 3 | a schema and role per family | RLS on every family table; a test that one family's role cannot read another's schema, and that the anon key reads nothing |
| 4 | family request bodies | `.strict()` zod schemas and response DTOs, never rows |
| 5 | kill switch, admin and ratification routes; service-to-service calls | authority from the session; admin role for flips; audience-bound service tokens |
| 6 | the embed and partner `return_to` | a per-tenant allowlist; no redirect from request input |
| 7 | workers and ingest | no shell; `fetch` only; containers run non-root with a read-only filesystem |
| 8 | rung resolved, act declared, death declared, claim overturned, switch flipped | append-only with actor and request id, so the Auditor can reproduce an outcome from the repo |
| 9 | per-family environment | each service holds only its own secrets; no secret in an image layer; TruffleHog also on the build context |
| 10 | partner API keys | stored hashed, never plain |
| 11 | new libraries (cointegration, GDELT client) | vet each name and age before adding; prefer the in-house maths pattern |
| 12 | one image per family | Dependabot plus an image scan per target; minimal dependencies |
| 13 | an embed script, if any | a version-pinned path with SRI; prefer a frame to a script |
| 14 | embeds | `frame-ancestors` per tenant on the embed route only; promote `script-src` from Report-Only to enforced before any partner |
| 15 | the embed route | the **only** route that may be framed; a header test on both sides |
| 16 | Event Night media, calibration cards | private Blob with signed URLs |
| 17 | containers | `NODE_ENV=production`, no source maps, no version leak on the health routes |
| 18 | partner keys, service tokens | expiring, scoped per tenant, a revocation list |
| 19 | queue and outbox messages, webhooks, evidence attachments | zod before use; size and type caps |
| 20 | the API error envelope | a fixed message to the client, the detail and a request id to the log; extends S18 item 20 |

**Perspective shift (the nine, read from the files above; classifications per the skill).**

*Decision:* move new market types from routes inside one Next app, sharing one pool, one proxy and one deploy, to modules with a manifest, an API and their own container behind a kernel no family can bypass. *Nuance:* isolation buys availability, not solvency, and the kernel stays a shared part.

- **Harmonic (blocks now).** (a) The shared choke points above: a bug in `proxy.ts` or an unbounded query reaches every route | 5, LP and Auditor | quantified | measured. (b) Over/Under and two of the "six formats" are advertised with no path in the repo | 3, Auditor | argued | measured. (c) The CEO-guidance examples against a regulatory climate that is moving against individual-company markets | 9, Insider and Auditor | argued | research (a claim).
- **Chaotic.** (a) A container per family is a cost at one operator and a handful of markets, and is needed at scale; the interaction surface grows as n(n−1)/2, so every added container adds pages at 2am. It flips when a second family has its own release cadence or three are live; until then workers are separate containers and families run as one image with `FAMILY` selecting a route group | 5, LP and Sybil | quantified, assumed. (b) Pool budgets: eight family services at two instances and a pool of 5 is 80 connections against a pooler limit ‹verify› | 5, LP | assumed. (c) Free-play Event Night is safe now and may be read as gambling where prizes attach, as precedent arrives | 9, Auditor | argued.
- **Convergent.** Technical wants a breaker with a degraded answer, Societal wants a harmed subject's market pausable at once, and both land on **a per-family kill switch that freezes entries and keeps exits open** (never trap users; this also needs the S5 sell path and ticket guard). Highest confidence in this pass.
- **Absent.** The kernel is a single point of failure by design, so every isolation claim stops there; "read-only mode" has to be built and tested, not assumed. The second holder of the family manifests (perspective 6): manifests are the written record of each family's coefficients and gates.
- **Roots.** One deploy, one pool and one proxy is shared fate (explains the choke points); formats were claimed before they were built (explains Over/Under and the six formats); the regulatory climate moved while the examples did not (explains the CEO examples).

**The same nine, from the user's seat** (a trader, a creator or a partner's customer; what each update does to the person using it). *Note:* the founder has twice written "12 perspectives"; the skill defines **nine** (three lenses at three horizons) and six personas, so it was applied as written. If three more were meant, name them.

- **1. Customer / User, now (Auditor, Insider).** A new format the user cannot audit is a format they cannot trust: every card shows its resolution criterion, source and close time **before** the stake button (the rule already stated in Boardy's compliance lines). Harmonic.
- **2. Customer / User, at scale (Sybil, LP).** A "resting" family reads as a rug unless the user sees why, for how long, and that **exits stay open**. The freeze copy and an always-visible exit are part of the kill switch, not an extra. Harmonic.
- **3. Customer / User, at maturity (Auditor, Drainer).** The public calibration board becomes what users trust and what a Sybil farms (easy markets, wash trades). Score only markets with enough independent traders, weight by difficulty, and test that a wash-trade fixture does not move a rank. Chaotic: fine at ten markets, fails at ten thousand.
- **4. Employee / Business, now (Insider, Statistician).** Nine families on day one breaks "simple enough to play". The flagship ruling (D1) is the **first-run experience**, not only an investor story: one format first, the others revealed with use; time to first market is the measure.
- **5. Employee / Business, at scale (LP, Sybil).** The concierge and first-line support must read the family registry for each family's status, so neither describes a resting family as live; `knowledge.md` is one file and goes stale per flip. Per-family help text comes from the manifest.
- **6. Employee / Business, at maturity (Insider, Auditor).** A manifest-generated "How this market works" card keeps docs, UI and decks from drifting (the register found the taxonomy stated four ways). One source for user-facing copy.
- **7. Technical / Societal, now (Statistician, Drainer).** Event Night is free-play: a visible FREE-PLAY label on every screen, no cash-out path (a test), and no real-money surface inherits the near-miss display (`dopamine-engine.tsx` is already barred there).
- **8. Technical / Societal, at scale (Sybil, LP).** Partner embeds put our markets inside an operator's retention marketing. The user needs a settings screen for the three data products (market, sentiment, behaviour), with export and delete, **before** partner mode opens; aggregated signals only.
- **9. Technical / Societal, at maturity (Auditor, Insider).** Claims about named people: the label says "claim", never "liar"; a correction log is public; **a report-this-market control on every card** with a documented takedown path (Boardy: before launch, not after).
- **Convergent.** 2 and 9 both ask for a visible restoration path: exits open while frozen, and corrections logged and shown. **Absent.** What a user does in a resting family who wants to hedge (Shield is loss mitigation, not a hedge instrument); what a first-run user with no wallet sees.

| Update | What the user sees | Acceptance, from the user's seat |
|---|---|---|
| Over/Under, Progression ladder | threshold, source, close and payout before staking; "rung 2 resolved, rung 3 live at 61%" | a keyboard-only run from card to stake to resolution trail (S14) |
| Z-Liar | a score with the claims behind it | every score links to its claims; the word "claim"; a correction log |
| Multi-outcome (after D2) | n options summing to about 100% | the on-screen prices sum within tolerance |
| Event Night | FREE-PLAY label, timers, shared leaderboard | no debit path to a real balance (test) |
| Kill switch | a "resting" banner, a reason, exits open | with one family stopped, the user can still sell |
| Kernel read-only | browse works, trading disabled with a reason | a banner test with the kernel stopped |
| Calibration board | ranks that cannot be wash-traded | a wash-trade fixture leaves ranks unchanged |
| Share card and embed | probability, criterion, "not advice", a report link | the embed route is the only framable route |
| Partner mode | the partner's branding, our API | no tenant sees another's users; consent shown first |
| Regulatory class | "not available in your region" with the reason, never a blank | a geofence test per market type |
| Data products | three toggles, export and delete in settings | each toggle changes what is stored (test) |

**Steps.** (1) **Decisions** (D1 to D6, below). (2) The manifest contract, the registry and the two tests (a manifest per type; no cross-family import) in `check-gates`, each proven to fail on a mutated copy. (3) `regulatory_class`, a geofence gate and the individual-company refusal rule in the kernel; strike or counsel-clear the CEO examples. (4) Wire what exists, in order: Over/Under in the app (the contract is built; run the Solidity checklist first), then the Progression ladder, then multi-outcome after D2; one loop test per format (D1) and relabel the infographic's six formats, or mark the unbuilt ones planned in the UI. (5) The research surfaces: calibration board, shareable card and embed, saga recap, Event Night (free-play). (6) The three data products, the licensed-data register and the resolver whitelist. (7) The services: per-family image target and compose profile, the gateway and `callUpstream()`, per-family role, schema, pool and `statement_timeout`, queue and outbox, `/health/live` and `/health/ready`, the kill switches, `<FamilyBoundary>`, an OpenAPI file per family, partner mode. (8) **The chaos test:** a compose test stops each family container in turn and asserts that the web app, the kernel and every other family still answer, and that the stopped one answers "resting", not 500. **Exit:** this coverage table re-run, every row either built (a test walks create to payout) or labelled planned in the UI, no surface claiming a format with no path, and the chaos test green. **Built 2026-11-18, verified locally (type-check clean, 1,240 tests pass, the repo's gates green):** `lib/families/` (manifests and the registry, with tests that every `MARKET_TYPES` entry has one, that classes agree with `CLASS_OF_TYPE` and that no manifest imports `app/`, `components/` or a sibling); `lib/family-switch.ts` (live, frozen, off; **exits allowed in every mode**, a tested invariant; an unrecognised value freezes entries); `lib/upstream.ts` (`callUpstream`: timeout, retry budget, circuit breaker per key; the test found and fixed a race that reported a timeout as a generic failure); `lib/payout-vector.ts` (the kernel's resolution primitive, with a conservation test); `lib/over-under.ts` (a mirror of `MADMarketFactory.sol`, with a settlement-conservation test); `lib/db-config.ts` (pool options, plus an **opt-in** `DB_STATEMENT_TIMEOUT_MS`, off unless set; test it against the Supabase pooler before relying on it); `components/family-boundary.tsx`; `sql/0029_family_controls.sql` (`regulatory_class` on `markets` and `perp_markets`, and an append-only `family_events` table, RLS on, nothing for the API roles; the migration gate reads it as idempotent); the timing guard `revenue-model.perf.test.ts`. **Lesson recorded:** the local checkout's `node_modules` (vitest 4.1) is older than the lockfile (vitest 5), so a green local type-check does not prove CI will pass; CI is the check. **Not built:** wiring any of it into a route or screen (the libraries are the verified cores they will call); the `FAMILY` image target and a compose profile per family (a container that merely sets an environment variable is not isolation until the routes honour it); the gateway; OpenAPI files; the chaos test; partner mode; Docker has still not been run locally, and CI remains the check for the image.

**Decisions for the founder.** D1: the canonical type list (proposal: the eight coded types plus the spread family; Zeitgeist and Five Faces as perpetual families, not types) and the flagship family (Boardy's open question). D2: the CIRO ruling for multi-outcome, bracket and any live format. D3: **where family containers run** (the Dockerfile names Cloud Run; MASTER says Vercel and Neon, with Supabase as the target; Vercel serves the web app, the containers need a host). D4: conviction in the Outlier Ventures sense: a bridge market (a prediction market on the milestones of their problem stacks, System State section 13) or leave it, and say so in the decks. D5: whether Event Night ships free-play only. D6: whether the individual-company examples stay. The **revenue model** (three years and a fourth) takes its volume mix by family from the audit table.

#### Revenue model, Years 1 to 4 (modelled, not a forecast; added 2026-11-18)

*Why this shape.* Register row 4 (one revenue model) is a founder decision, so this does not replace a deck figure. It fixes a method, shows what the platform's own fee canon supports, and adds a **Year 4**. **Nothing here goes into a deck, the site or the concierge until the founder picks the model (D7).**

**Method, measured against code.** Fee is 1.88% of volume (`PLATFORM.FEE_BPS`). `splitFee` takes the creator cut off the gross on creator-made markets only (rung 28.8, 40 or 60%), then 28.8% of the remaining net goes to the community pool and the rest is the protocol's. So **protocol keep = volume × 1.88% × (1 − m × c) × (1 − 0.288)**, with m the creator-made share of volume and c the average creator rate. **Assumed:** m = 10, 25, 40 and 50% in Years 1 to 4; c = 40% (the middle rung `revenue-engine.ts` uses). Every family pays the same 1.88%, so the family mix does not change fee revenue; it changes how much volume each family can carry (Boardy's targets: Gossip-Cop at least 25% of volume and Epiphanies at least 15% by Year 2; persistence perps at least 40% of Saga volume).

**Volume anchor.** The deck's own 36-month table at range midpoints: Year 1 $0.75B, Year 2 $1.46B, Year 3 $3.91B (the stated Year 3 range is $3.6B to $4.2B). Year 4 is stated nowhere: **assumed 1.5× Year 3**, with the sensitivity below. Scenarios scale the deck path to 100%, 50% and 25%.

| Scenario | Year | Volume | Gross fees | Creators | Community | Protocol keep |
|---|---|---|---|---|---|---|
| Deck path | 1 | $0.75B | $14.0M | $0.6M | $3.9M | $9.6M |
| Deck path | 2 | $1.46B | $27.4M | $2.7M | $7.1M | $17.6M |
| Deck path | 3 | $3.91B | $73.4M | $11.7M | $17.8M | $43.9M |
| Deck path | **4** | $5.86B | $110.1M | $22.0M | $25.4M | $62.7M |
| Half | 1 | $0.37B | $7.0M | $0.3M | $1.9M | $4.8M |
| Half | 2 | $0.73B | $13.7M | $1.4M | $3.6M | $8.8M |
| Half | 3 | $1.95B | $36.7M | $5.9M | $8.9M | $22.0M |
| Half | **4** | $2.93B | $55.1M | $11.0M | $12.7M | $31.4M |
| Quarter | 1 | $0.19B | $3.5M | $0.1M | $1.0M | $2.4M |
| Quarter | 2 | $0.36B | $6.9M | $0.7M | $1.8M | $4.4M |
| Quarter | 3 | $0.98B | $18.4M | $2.9M | $4.4M | $11.0M |
| Quarter | **4** | $1.46B | $27.5M | $5.5M | $6.3M | $15.7M |

**What it shows.**
1. On the deck's own volume path the fee canon gives **$73.4M of gross fees in Year 3** (the earlier cross-check said about $73.3M at $3.9B): creators $11.7M, community $17.8M, protocol $43.9M. The deck's Year 3 gross of $132M to $154.5M therefore leans on about **$81M (52%)** from streams `revenue-engine.ts` marks planned or partial (casino, marketplace, MoonPad, staking), plus NFT auctions. **A fee-only $154.5M needs about $8.2B of volume**, roughly twice the stated Year 3 volume.
2. Year 4 on the deck path, with the Year 3 multiplier at 1.25×, 1.5× and 2.0×: volume $4.88B, $5.86B and $7.81B; gross fees $91.8M, $110.1M and $146.9M; protocol keep $52.3M, $62.7M and $83.7M.
3. **The unmeasured driver is volume per active user.** The deck path implies about **$434 of monthly volume per daily active user** in Year 3 ($325.5M a month over 750,000). No beta number exists yet; the funnel instrumentation in R6 replaces this assumption.
4. Fee on round trips between accounts one controller owns is not demand (the Sybil seat in perspectives 2 and 8): count revenue on volume net of same-controller round trips once that can be measured (the effective-independent-information metric).
5. **Not in the base:** funding revenue (Boardy targets at least 8% of VERSUS volume), Shield premiums (a pass-through to the reserve, never revenue here), pack sales, staking spread, marketplace and loans (planned).

**Where a three-year model exists and gets a Year 4 once D7 is settled:** both in-app decks (the section 08 table and the Y1 to Y3 chart), `whitepaper-sheet.tsx`, `lib/node-registry.ts`, `site/FACT_LEDGER.md`, `docs/boardy/INVESTOR_PRESENTATION.md` and `docs/maths/MAD_GAMBIT_MATHS_ENGINE.html` (both superseded), `3MIN_PITCH_NOTES.md`, the traceability matrices, `THREAD_CLOSEOUT.md` and the execution package's diligence questions. A Year 4 row needs Year 4 figures, which exist nowhere outside this model, so none was added to a surface.

#### Benchmark-based projection, Years 1 to 4 (computed 2026-11-18; a range, not a forecast)

*What was asked:* the four-year figures now, built from credible outside data on prediction and conviction markets plus our own maths. *Where the code is:* `verify/lib/revenue-model.ts` (pure, deterministic), `revenue-model.test.ts` (31 tests), `revenue-model.perf.test.ts` (a timing guard with generous budgets that runs in CI; a `vitest bench` file was tried and removed because vitest 5 has no `bench` export, which failed the type-check on CI while passing on the older vitest installed locally). Years 1 to 4 are **2027 to 2030**, an assumption: the real-money launch is undated and the beta runs on play credits.

**Sources read, with status.** *Reported:* Pew Research Center (2026-09-23, from The Block): combined Kalshi and Polymarket monthly notional volume $26B in May 2026, $53B in July, $47B in August, with the monthly table by category (19 months, held in the code and tested to reproduce those headlines); Pew (2026-07-22): the median Polymarket trader made 46 trades on 10 active days in a 42-day window and the average spent about $600; Dealroom summarising The Information: Kalshi annualised revenue above $4B in July 2026 against above $2B two months earlier, June operating expenses of $300M (mostly marketing), a $40B valuation under discussion, Polymarket about $20B; Sacra (estimates): Kalshi at about $25M annualised at the end of 2024, $735M at the end of 2025, $5B at the end of October 2026, sports about 80% of fee-generating volume in June, and **parlays about 50% of volume during the World Cup against about 2% before**; TRM Labs: volumes above $20B a month by early 2026, Robinhood's 27 million funded accounts. *Derived:* Kalshi's realised take is about **0.83% of notional** (annualised $4B over July's $40.1B a month); the Pew spend implies about $5,200 per trader a year. *Not found:* any credible sizing of conviction markets as a category (the Outlier Ventures paper sizes nothing), of perpetual prediction markets beyond Kalshi's launch, or of the culture and entertainment slice itself.

**Method.** (1) Market notional: 2026 estimated at **$446.9B** (reported January to July $211.9B, Pew's August $47B, September to December held at the August level, an assumption); grown by a scenario path. (2) The culture and entertainment slice: Pew's "other" bucket held **$2.8B of notional in July 2026 (5.3% of the total), 5.2 times July 2025 in dollars but down from 26.8% of the total**, because sports exploded; culture is a part of "other"; **assumed a quarter of it, 1.4% of the total** in the base case, rising to 2.8% by 2030 (Robinhood's CEO expects sports to become a minority; this is the least supported assumption, and the low case holds it near flat). (3) Notional to stakes: the venues count every contract at its $1 payout, while our fee is taken on dollars staked; **assumed 0.5**. (4) Our share of the slice, by stake, assumed: base 0.5%, 1.5%, 3% and 5%. (5) The fee waterfall is the code's own `splitFee`: 1.88% of stake, the creator rung (40%) off creator-made markets only, then 28.8% of the remainder to the community, the rest the protocol's; creator-made share of volume assumed 10, 25, 40 and 50%. (6) **Two risk costs the revenue lines hide**, from our own maths: the house's DL-LMSR inventory (worst case α(V)·b·ln n, about **$1,030 per binary market at $60K of volume**, so a market needs about **$55K of volume** for 1.88% fees to cover it; 25% of the bound assumed realised) and the **Shield**, whose payout is a flat 28.8% to 60% of a lost stake against a premium of 2% to 4%, so its margin per opted-in dollar is premium minus recovery times P(loss): negative unless P(loss) is under **10.4%** at 3% and 28.8% (7.5% at 40% recovery, 5% at 60%). (7) Present value at 25% (assumed, a venture-stage rate); a seeded Monte Carlo (2,000 draws, seed 2026, lognormal spreads on growth, culture share, capture and Shield opt-in); one-at-a-time sensitivity.

**Scenario inputs (assumed).**

| | Low | Base | High |
|---|---|---|---|
| Market growth, years 1 to 4 | 25, 15, 10, 6% | 55, 32, 20, 14% | 100, 55, 32, 22% |
| Culture share of total notional | 1.0, 1.1, 1.2, 1.3% | 1.4, 1.8, 2.3, 2.8% | 1.8, 2.6, 3.6, 4.8% |
| Our share of the slice | 0.2, 0.6, 1.2, 2% | 0.5, 1.5, 3, 5% | 1, 3, 6, 10% |
| Creator-made share of volume | 8, 18, 30, 40% | 10, 25, 40, 50% | 12, 30, 45, 55% |
| Shield opt-in (of volume) | 10% | 15% | 20% |
| Market notional, year 1 and year 4 | $559B, $749B | $693B, $1.25T | $894B, $2.23T |

**Results, US$ millions** (volume is dollars staked; "protocol keep" is after creators and the community; "contribution" is the keep after the LMSR subsidy and the Shield, **pool-capped** meaning Shield payouts are limited to 25% of the keep, the Shield pool's funding share).

| Scenario | Year | Volume | Gross fees | Creators | Community | Protocol keep | LMSR subsidy | Contribution, pool-capped |
|---|---|---|---|---|---|---|---|---|
| Low | 1 (2027) | 5.6 | 0.11 | 0.00 | 0.03 | 0.07 | 0.02 | 0.03 |
| Low | 2 | 21.2 | 0.40 | 0.03 | 0.11 | 0.26 | 0.09 | 0.11 |
| Low | 3 | 50.9 | 0.96 | 0.11 | 0.24 | 0.60 | 0.22 | 0.23 |
| Low | **4 (2030)** | 97.4 | 1.83 | 0.29 | 0.44 | 1.09 | 0.42 | 0.40 |
| Base | 1 (2027) | 24.2 | 0.46 | 0.02 | 0.13 | 0.31 | 0.10 | 0.13 |
| Base | 2 | 123.4 | 2.32 | 0.23 | 0.60 | 1.49 | 0.53 | 0.59 |
| Base | 3 | 378.5 | 7.12 | 1.14 | 1.72 | 4.26 | 1.63 | 1.57 |
| Base | **4 (2030)** | 875.6 | 16.46 | 3.29 | 3.79 | 9.38 | 3.76 | 3.27 |
| High | 1 (2027) | 80.4 | 1.51 | 0.07 | 0.41 | 1.03 | 0.35 | 0.42 |
| High | 2 | 540.3 | 10.16 | 1.22 | 2.57 | 6.36 | 2.32 | 2.45 |
| High | 3 | 1,974.9 | 37.13 | 6.68 | 8.77 | 21.68 | 8.48 | 7.78 |
| High | **4 (2030)** | 5,354.3 | 100.66 | 22.15 | 22.61 | 55.90 | 22.99 | 18.94 |

Cumulative protocol keep, years 1 to 4: **$2.0M, $15.4M and $85.0M**; present value of the pool-capped contribution at 25%: **$0.4M, $2.6M and $13.6M**. Base case implied traders at the Pew median spend: about 4,600, 23,700, 72,600 and 167,900. **Monte Carlo, base, Year 4:** volume P10 / P50 / P90 of **$400M / $932M / $2,048M**; pool-capped contribution **$1.5M / $3.5M / $7.7M**. **Sensitivity, base Year 4 keep ($9.38M) at ±20% on one driver:** capture, culture share and stake-to-notional each move it to $7.5M or $11.3M (they are linear and tied for the largest); market growth to $7.8M or $11.2M; the creator-made share the other way, $9.8M at −20% and $8.9M at +20%; the Shield opt-in rate does not change the keep, only what the Shield costs.

**What it says.**
1. **The deck's Year 3 does not follow from outside data.** $3.9B of Year 3 volume is **31% of the whole base-case culture slice** (about 12% in the high case), and a fee-only $154.5M needs about $8.2B of volume. Base Year 3 here is $378M, about a tenth of the deck's. The benchmark path supports the *shape* (fast, then slowing) but not the *size*.
2. **The Shield as specified costs more than the platform keeps.** Base Year 4: **$15.0M** of net Shield cost against a $9.4M protocol keep, a contribution of **−$9.4M** unless payouts are capped; the code's payout functions have no pool limit. A Shield of 28.8% recovery is only solvent where the stake rarely loses (under 10.4%), and the premium does not rise with P(loss). This is a pricing and design finding for S5 and the Shield sheet, not a rounding.
3. **Our fee is at parity, not at a discount.** 1.88% of stake is about 0.94% of notional at an even price, against Kalshi's realised 0.83%. There is no room argument for a lower rate and no obvious evidence for a higher one.
4. **Depth per market matters.** At about $55K of volume a binary market covers its own worst-case house loss; many culture markets on the large venues sit below that, so the LMSR subsidy line is a floor on the cost of a long tail.
5. **Parlays are a missing revenue family.** Sacra's estimate (about half of Kalshi's World Cup volume) makes combos material; the audit's row 9 has no path for them.
6. **The culture share of total volume is falling while its dollars rise.** Any pitch that says culture is a growing share of prediction markets is contradicted by the same data; the defensible claim is that it is a growing market whose share has fallen as sports grew.

**Not in these figures:** funding revenue, pack sales, staking spread, the marketplace, loans and non-fee streams (planned); real-money conversion from play credits (the beta cannot measure it); taxes, operating costs and marketing (Kalshi's June operating expenses were about 90% of its monthly revenue, a reminder that acquisition is the largest cost in this category); any effect of the platform creating demand rather than taking a share of existing demand.

**Applied 2026-11-18 on the founder's approval.** *Both in-app decks* (`public/pitch/index.html`, `madhats-gambit.html`): the tickers, tiles, metric items, chips, invest terms and slide stats now read Year 4 base figures ($0.88B volume, about 168K traders, $16.5M gross fees, range $1.8M to $100.7M); the revenue bar chart is four bars of base-case gross fees and the user chart is implied active traders; the "36-month" cards, the section 08 table and the `madhats-gambit.html` allocation, community, stream and P&L blocks are replaced by Years 1 to 4 (volume, gross fees with low and high, creators, community, protocol keep, and in the second deck the LMSR and Shield costs and the contribution), with the method and the "$154.5M was an upside" note in the footnotes; EBITDA, D30 retention, LTV:CAC, the Month 5 to 7 breakeven and the opex ramp were removed because the model has no operating costs and no source supports them; the TAM, SAM and SOM slide and the "$2.9T Entertainment / $30B Prediction" lines now read the sourced $447B (2026 estimate), the $9.7B culture slice (2027, modelled) and a $48M Year 1 notional; the Shield-pool claims ("+$49M net pool", the Monte Carlo tile) are labelled *under validation* because they assume payouts limited to the pool, which the code does not do. *Elsewhere:* `components/whitepaper-sheet.tsx` (section 07) and `lib/node-registry.ts` (the platform-intel node) carry the same figures; the data room (`datahouse/index.html`) has a new **Model** section with the scenario table, every input with its source and status, the findings and the risk costs, and its Documents and Status cards are corrected; `site/index.html` lists the model in the data-room panel and states the Shield and financial-model gaps; `site/FACT_LEDGER.md` has a new "Financial model and market data" section. **Left as they were, and still unsourced:** the `$167B` (kept, under validation), the `$200M to $500M` TVL target, the iGaming-analogue retention claims elsewhere in the decks, the Year 3 user-target prose in places the grep did not reach, and the non-fee stream splits in the allocation tables (now labelled planned).

**D7 2014 UPDATED 2026-11-18 (founder).** First answer: wait for beta data. Then: the Year 1 to 4 figures are wanted now, from outside benchmarks (the section above). The beta route stays as the way to replace the assumptions with measurements. Until then no deck, site or concierge revenue figure changes and no Year 4 is added to a surface; the model above stays a method and three scenarios. The decks still carry $154.5M (and $9.6M and $48M for Years 1 and 2), about 52% of the Year 3 figure resting on streams marked planned: that exposure stands until the beta numbers land, or until a "modelled, under validation" label is approved (the $167B precedent).

**What the beta can and cannot give.** The beta runs on play credits (`DEMO_START_CREDITS`, the placeholder `madx/buy`), so it measures **behaviour** (activation, stake size, trades per user, retention, creator share) and **not real-money volume**. The model also needs a play-to-paid ratio that no beta can produce before real money flows and the compliance route is chosen; until then the output is a behavioural range and is labelled as one.

| Input the bottom-up model needs | Recorded today | Gap | Fix |
|---|---|---|---|
| Active wallets per day | `events_stream`, distinct wallets (`m:wallets24h`) | none | keep |
| Volume per active user | `bets.amount` per day (`m:wager24h`) | `POST /bets` bypasses the book's `fill()` (S6), so bets and book volume can differ | read `market_book.cum_volume` and `market_prices` once S6 lands; reconcile the two until then |
| Trades per user per week, mean stake | `bets` | no per-user rollup in the insights run | add it to `agg_user_daily` |
| Creator-made share of volume (m) | `markets` carries the creator wallet | not computed | one grouped query |
| D1, D7 and D30 retention | `agg_user_daily`, `customer_login_events` | not computed | a cohort query in `insights-run` |
| Funnel: request, invite, first login, first market viewed, first stake, first payout (R6) | `beta_signups`, `beta_invites`, `events_stream`, `bets` | no event for first market viewed or first payout; time to first market is not stored | name the six events, add the missing two |
| Same-controller round trips (wash) | nothing | no link between accounts | an aggregated device or invite-code linkage, after the privacy review in R1 |
| Play-to-paid | nothing | needs real money | outside the beta |

**Re-run trigger (a proposal, assumed):** 14 consecutive days and at least 300 activated users. Then fill m, c, volume per active user and retention from the data, produce a range for Years 1 to 4 with the sensitivities above, and put it to the founder. Until then the model lives only in this file.

#### Baseline for the repeat audit (2026-11-16 @ `020b69d`; counted from the files, nothing executed)

| Signal | Now |
|---|---|
| New engine libraries with a caller | 0 of 4 (`lmsr-sell`, `exposure-gate`, `resolution-store`, `staking-share`); `spread-market` cannot open |
| Workflows covering `master-maths` / `contracts/madhat-core` | 0 / 0 |
| `lib/*.test.ts` files | 82 |
| Next migration number | 0029 (0027, 0028 Supabase only) |
| `focus-visible` / `aria-` occurrences in `app` + `components` | 17 / 254 |
| Six-digit hex literals in `components/` (all, not only off-token) | 650 |
| `next/dynamic` / `next/font` users | 3 / 0 |
| Client files that `fetch(` inside an effect | 36 |
| `<img>` without `alt` | 0 |
| Components carrying DEMO or placeholder text | 28 |
| Routes with a ledger-free exception | the `KNOWN_LEDGER_FREE` list (`bets`, `faces/exit` among them) |
| `npm audit` on the lockfile (all / production only) | 13 (9 moderate, 4 high) / 4 high |
| Open Dependabot alerts | 2 (1 high, 1 medium) |
| Routes returning a raw `error.message` | 5 (4 of them 500s) |
| MADConv exponent sum (M2) | 4.70 (×26.0 when every input doubles) |
| Fixed staking APYs still in `STAKING_TIERS` (M5) | 3 tiers shown with a rate (18.8%, 28.8%, 38.8%); funded budget library not wired |
| Account-priced code paths (M1) | 3: `calculateMppPrice`, `/api/v1/mpp/simulate`, the copy in `conviction-charts.tsx` |
| Surfaces calling 888,888,888 a "cap" (register row 5) | 6 files |
| Security checklist (S18) | 7 ✅ · 10 🟡 · 3 🔴 (counts the 20 rows above: held, partial, gap) |

---

## 6 · Environment constraints — these will hit the next session too

| Blocked | Evidence | Consequence |
|---|---|---|
| `registry.npmjs.org` | direct `curl` → **403** (host is in `no_proxy`, so it's egress policy, not the proxy) | No `npm install`. Local typecheck, lint and tests **do** run if `verify/node_modules` is a junction to a checkout that has them (§7, 2026-11-19). **Never hand-edit `package-lock.json`** — CI runs `npm ci`. |
| `vrf.chain.link`, `docs.chain.link` | proxy `EGRESS_BLOCKED` | VRF constants marked **‹verify›** must be read off live docs. |
| `*.neon.tech`, TCP 5432 | 403 / unreachable | No agent can inspect or merge the databases. |
| `github.com` (WebFetch) | `EGRESS_BLOCKED` | Can't check action release notes — why `setup-node@v4`, `upload-artifact@v4`, `dependency-review-action@v4` were left alone. WebSearch still works. |
| Cross-org `add_repo` | *"cross-tier adds are not supported"* | Session scoped to `maddegen`; `The-MDC/*` repos unreachable. |
| v0 MCP server | disconnected | Couldn't query v0 chats (Part 0 §7). |
| Blockscout MCP (free tier) — added 2026-11-09 | ~**10 tool calls per free session**; one session was declared dead after two (the unlock call and one address lookup). The server's own notice says that from **2026-10-08 all requests require a PRO key** (`https://mcp.blockscout.com`). | Budget the calls and pick the address that matters most. The `0xb61ae772…fd18` read (§3) was the half that got through in that session; `0x6972…151f` was read later, in another. |
| MCP servers drop and reconnect mid-session — added 2026-11-09 | github, Blockscout, Vercel, Figma, Linear, HuggingFace and others, in both directions; calls fail with `InputValidationError` or a hard disconnect. `Github_MCP` once failed to connect while the `github` MCP server worked. | Re-load the schema through `ToolSearch` — a tool that worked ten minutes ago may need re-fetching. Use whichever server is up. |
| **A fresh git worktree has no `node_modules`** (found 2026-11-01, local Windows) | Junctioning the main checkout's `verify/node_modules` in works for `tsc`, lint and vitest, but **Turbopack refuses it** ("files outside of the workspace root are not compiled" → every page 500s). | Run `next dev --webpack`. Headless/automated user agents get a **403 from `proxy.ts`**, and every page and API route — `/api/v1/paseome/frontier` included — sits behind the beta gate, so a local check needs `GUEST_LOGINS` set and a sign-in at `/beta`. Webpack dev takes 20–90 s per page compile on this machine; a chunk request that arrives mid-compile times out (`ChunkLoadError`) and is not a code fault. **Check a page or a lazy chunk on a production build instead:** `next build --webpack` (~4 min here), `mkdir -p .next/standalone/.next && cp -r .next/static .next/standalone/.next/ && cp -r public .next/standalone/` (`-p` matters: the standalone build already creates `.next/standalone/.next`, so a plain `mkdir` fails and the `&&` skips both copies), then from `.next/standalone` run `PORT=… HOSTNAME=127.0.0.1 GUEST_LOGINS=… CAPTURE_ALLOWED_USERS=… node server.js`. A hidden in-app Browser pane runs no `requestAnimationFrame` or IntersectionObserver, so WebGL and lazy-mount checks cannot be done there — drive headless Edge over DevTools (`verify/scripts/paseome-graph-smoke.mjs` is a worked example). `npx tsc` once answered *"This is not the tsc command you are looking for"*; `./node_modules/.bin/tsc --noEmit` works. |

### Not as blocked as this table has been saying (corrected 2026-08-26)

"No `npm install`, no local typecheck" was half right and cost a lot of
verification that was available all along. `npm install` is genuinely dead. The
rest is not:

| Actually available | Where | What it buys |
|---|---|---|
| `tsc` | `/opt/node22/bin/tsc` (global, no `node_modules` needed) | Real **parse / syntax / JSX-nesting / arity / iteration-target** checking — see the exact invocation below. Filter out `TS2307` (unresolved module), `TS70xx` (implicit any) and `TS18046/TS2571` (unknown): those are artefacts of missing `@types`. **Anything left is a real error.** |

**Use the project's own compiler settings, or the check is worse than useless.**
`tsconfig.json` targets **`es5`** with no `downlevelIteration`. A first attempt at
this ran `--target es2022`, passed 333 files clean, and shipped a route that
failed Vercel's type-check immediately on `for (const [k, a] of someMap)` —
`TS2802`. At `es5`, `for...of` and spread over a **Map, Set or any iterator** are
compile errors; arrays and strings are the only things TypeScript
special-cases. Use `.forEach()`.

The global `tsc` is a 7.x build, which **hard-errors on `target=es5`**
(`TS5107`) unless `--ignoreDeprecations 6.0` is passed — and it errors *before
type-checking*, so the run prints nothing and looks clean. That is this repo's
signature trap: a green gate that scanned nothing. Always prove the invocation
can still fail by compiling a two-line probe with a `for...of` over a `Map`
first; if it does not report `TS2802`, the real run means nothing.

```sh
tsc --ignoreConfig --noEmit --skipLibCheck --strict --ignoreDeprecations 6.0 \
    --jsx react-jsx --target es5 --lib dom,dom.iterable,esnext \
    --module esnext --moduleResolution bundler \
    $(find app components lib hooks context -name '*.ts' -o -name '*.tsx' | grep -v '\.test\.ts')
```

Next's build bails at the FIRST type error, so CI shows one; this shows all of
them. The same route had three.
| `eslint` 10 | global | Not wired up — no flat config resolves without `eslint-config-next`. Noted so the next session does not re-discover the binary and assume it is usable. |
| Chromium + `http-server` | `/opt/pw-browsers/chromium-1194/chrome-linux/chrome`, global `http-server` | **Components can be rendered and looked at locally.** See §7 for the recipe. |

The npm-registry block never implied a rendering block; the two were merged into
one sentence and the second half was never tested.

**And on 2026-10-27 the npm registry itself was reachable.** `npm ci` completed in ~31 s in
`verify/`, and `tsc --noEmit`, `vitest run` (450/450), `next build` and a Playwright smoke test
all ran locally against the real lockfile. Egress policy varies by session, so test with one
`npm ci` before assuming either state — and still never hand-edit `package-lock.json`.

---

## 7 · Things a future session will get wrong without this

- **GAFFE-O-MATIC's engine must stay transcendental-free — 2026-12-01.** `lib/pinball/engine.ts` uses only + − × ÷ and `sqrt` so a browser's game and the server's replay agree bit for bit; `engine.test.ts` fails on `Math.sin/cos/exp/log/pow/random`. Changing any geometry or rule invalidates in-flight runs: bump `ENGINE_VERSION`, and the finish route rejects runs started on the old one.
- **Never rotate `GAMBITS_VAULT_KEY` — 2026-12-01.** It keys the journal's hash chain and encrypts its memos. Changing it makes every existing entry fail verification and its memos unreadable, and the admin vault view reports a broken chain. There is no re-key tool yet (a migration that re-hashes in order, keeping the old key to verify first, would have to be written and tested). Store the key in the secret manager, keep a sealed offline copy, and if it leaks, freeze with `GAMBITS_KILL=true` first.
- **GamBits move only through `post()` in `lib/gambits-store.ts` — 2026-12-01.** It is the one function that touches `gambits_accounts`, under the journal advisory lock (lock order: a profile's lock, the journal lock, then account rows; taking a row first deadlocks against a bounty payout). Do not add a second writer, a wallet-to-wallet path (the table forbids it) or an UPDATE of a balance.
- **The founder's `C:\mdc\mpp` clone is not a place to work — 2026-12-01.** It sat 96 commits behind `main` with 105 uncommitted changes, plus 12 worktrees under `.claude/worktrees/` from earlier sessions. Do not pull, reset or clean it. Creating a worktree there needs the founder's word (the auto-mode classifier refused one on 2026-12-01); the GitHub API route used in this session needs no checkout.
- **The maths has ONE home, and it is not this file — 2026-11-18.** `docs/maths/MAD_GAMBIT_MATHS_ENGINE.html` (the Engine Room, twenty sections). Parts VI and VII here are pointers; do not restore them or write a second maths document. `CANONICAL_NUMBERS_2026-08-19.md`, `MATH_AND_FORMULAS_REFERENCE.md`, `03-MATH-ENGINE-APPENDIX.md` and the maths skill's `canonical-numbers.md` were deleted (git history). The code still wins over the file. The legacy docs were deleted **without a line-by-line diff**: card, pack, tournament and Dutch-auction formulas may be missing from the Engine Room (§8, §10, §11 are summaries). Check git history before saying a formula never existed.
- **Local tests run, despite what §6 used to say — 2026-11-19.** From PowerShell: `New-Item -ItemType Junction -Path <worktree>\verify\node_modules -Target C:\mdc\mpp\verify\node_modules`, then `node node_modules/vitest/vitest.mjs run`, `node node_modules/typescript/bin/tsc --noEmit` (and `-p tsconfig.tests.json`), the ESLint shim, and `node scripts/check-gates.mjs`. Git Bash `mklink /J` fails ("syntax incorrect"). Remove the junction afterwards with `cmd //c "rmdir <path>"` (it does not delete the target). Never leave it behind (disk-hygiene rule).
- **A merged PR does not take later pushes — 2026-11-19.** #237 merged at 00:06 UTC; commits pushed to its branch after that (the MASTER stub and the conflict resolution) were not in it and needed a new PR. After a merge, branch from `main` again.
- **Signed commits and the local checkout.** After `verify/scripts/signed-commit.mjs`, bring the checkout level with `git reset -q HEAD -- <paths>; git checkout -- <paths>` (explicit paths; the harness refuses `git checkout -- .`) then `git merge --ff-only origin/<branch>`. Worktree files are **CRLF**: normalise (`split("\r\n").join("\n")`) before string replacement, or matches fail silently.
- **Large reads flood the session.** A raw Artifact read, a Gmail `get_thread`, a Drive search and a Claude Docs read each return tens of thousands of tokens inline. Read them through a subagent or with a narrow prompt, never in the main thread.
- **Bash tool quirks.** A heredoc containing apostrophes (`node - <<'EOF'` with `'s` in the body) fails to parse: write the script to the scratchpad with the Write tool. `jq` is not installed.

- **There is one repo; never work in a clone of the retired private one — updated 2026-11-09.** `MADGambit-Official-MMP` was retired on 2026-11-09. A session can still open in an old local clone of it (the `MADGambit MMP` folder), and production once ran `955f8f7` after a hand deploy from that folder. Work in `MAD-MPP-2.23` instead. It is **public**, so check private material before pushing it.
- **A CLI production deploy can land STAGED and never go live — found 2026-11-03.** `vercel deploy --prod` built `44312bf` READY, with `target: production` and the project's production target pointing at it, yet `readySubstate: STAGED` and `aliasAssigned: false`: `madgambit.fun` stayed on the 2026-11-02 03:26 build, as it had through two earlier "redeploys". Confirm with `/v4/aliases?projectId=…` or by requesting a route only the new build has; `vercel promote <dpl_id>` makes it live in seconds. In the same check: `lib/bot-guard.ts` `PROBE_WORDS` must never hold a first path segment the app serves (bare `admin` 404'd the whole admin suite), and every `vercel.json` cron must be in `proxy.ts` `BEARER_PATHS` (`lib/cron-bearer-paths.test.ts` now enforces it). It happened again on the very next deploy (`59186f0`), so treat promotion as part of every CLI production deploy. `lib/probe-routes.test.ts` walks every page, API route and public file and fails CI if any of them looks like a probe. **Lint locally with `npm run lint`:** it loads `scripts/eslint-ts6-shim.cjs` so `typescript-eslint` 8 accepts TypeScript 7; a bare `npx eslint` refuses TS 7 and looks like a broken toolchain when it is not. CI's lint step is `continue-on-error`, so a green Verify says nothing about lint; read the step's summary line. **Better, found 2026-11-09:** deploy by Git source: `POST /v13/deployments` with `target: "production"` and `gitSource` `{type: "github", org: "The-MDC", repo: "MAD-MPP-2.23", ref: "main", sha}`. It builds that exact commit and promoted itself in about 70 seconds (`dpl_6rzAcGJYy2YkQbARZh3rm1kkzAk8`, `1bcea24`), while the 2026-11-06 CLI deploy `dpl_AVjWQLyrhZe6LCiU8PRjrKU8bYCf` sat STAGED for three days and never went live. `mad-mpp-2-23-two.vercel.app` is a manual alias that does not follow a promote; move it with `vercel alias set`.
- **Pitch decks drift; `lib/pitch-canon.test.ts` is the check — added 2026-10-27.** The founder's own copy of the 13-sections brief carried two arithmetic errors the engine does not make: MAD Tier at *68.6%* effective (it is 38.8% × 2 = **77.6%**) and a fee table whose Community column read "28%" in every row (it is **54.14 / 38.55 / 32.49 / 21.66** per 10,000). Every worked number in that brief is now pinned by a test. Change a slide, run the test.
- **Do not merge the out-of-date branches — audited 2026-10-27.** 44 branches have commits `main` lacks. Excluding the six kept in §3, file by file: 335 of the 503 files they touch are byte-identical to `main`; 120 were changed on `main` **after** the branch's last commit; the remaining 48 exist only on the branch and are retired plan/handoff docs, `.vercel/repo.json`, a `pnpm-lock.yaml`, a `.vade-report`, the retired Neon workflows, the redirected `/gambit` page, or a 3-line card-states stub. **Zero files are newer on a branch than on `main`.** These are superseded code, not lost features. Checked one by one: the open-pack fairness fix landed in a stronger form (persisted counter inside the paid transaction); `contracts/script/Deploy.s.sol` on `main` is a superset (adds the oracle and dispute voting); the July `satire-headline.ts` predates `main`'s September rewrite; `/gambit` is redirected to `/mpp2.23`, which mounts every component it had; the Dutch-auction rail, celebration sounds and Speed Insights all exist; and the `The-MDC` branch's CodeQL workflow would **conflict** with the CodeQL default setup already configured on the repo (actions, JS/TS, Python). Also: `claude/clever-wright-u59drb` shares no history with `main` (pre-rewrite orphan), the v0 container contract (`.mg-container`) is opt-in CSS nothing uses, and the NFT card system v2 lives in a root `src/` outside the app. The docs-only branches carry dated handoff/plan files, which the one-planning-document rule forbids.
- **The bot guard will block your QA unless you look like a person — added 2026-10-27.** `proxy.ts` returns 403 to curl, python-requests, headless Chrome and anything crawler-shaped *without a guest pass*; signed-in guests are never UA-blocked. So use `curl -u user:pass`, and in Playwright set a normal Chrome `userAgent` and launch with `--disable-blink-features=AutomationControlled` — otherwise `navigator.webdriver` is true and the capture guard puts an opaque veil over the page. `/robots.txt`, `/api/health`, `/health` and `/api/v1/health/db` stay open to everyone. Node's `fetch` (undici) is blocked the same way, so send a browser `User-Agent` from scripts too. To check whether the admin suite is configured without a credential, `POST /api/admin/session` with body `{}`: it answers 503 "Admin suite is not configured." when `ADMIN_*` is unset and 401 once it is set.
- **The capture guard veils automated browsers, and a veil swallows taps — found 2026-11-04.** `components/capture-guard.tsx` puts an opaque veil over any browser reporting `navigator.webdriver` (production builds only; development is exempt). A headless smoke test then "works" until the first tap, which lands on `.mg-capture-veil-card`. Do not script around it: run against a dev server, a build with `NEXT_PUBLIC_CAPTURE_GUARD=off`, or a server started with `CAPTURE_ALLOWED_USERS=<the guest you sign in as>` (the proxy sets `mg_cap=1`). `paseome-graph-smoke.mjs` detects the veil and exits 2 rather than bypass it.
- **The sale's ETH goal is nowhere in the repo, and the only rate is a code comment — found 2026-11-09.** `contracts/madhat-core/src/tokens/MADxToken.sol` says `Rate: 25,267 MADx per ETH` (imported 2026-07-21 from `demo-repository`; unsourced). On-chain (Arbitrum One, `0x6972…151f`, read 2026-11-09 via Blockscout): `maxTotalSupply` = 224,573,096 tokens, `totalSupply` = 0, and the token has no rate or raise fields — the sale logic is Crystex's. 224,573,096 ÷ 25,267 is **exactly 8,888**, which reproduces the cap as 8,888 ETH × 25,267 but is derived from the cap, not an independent source. The founder's 2026-11-09 answer (270 million purchasable, confirmed) needs 10,685.87 ETH at that rate and exceeds the cap by 45.4M. Do not multiply a guessed ETH figure: the campaign's ETH goal and rate have to come from the founder. ‹verify›
- **Sale terms — read from the live Crystex campaign and Arbiscan, 2026-11-11. SUBJECT TO CHANGE (founder): quote as current, not final.** Crystex campaign `e8ad5674-e209-4894-970a-c2ada023e4be` (page read 2026-11-11): **goal 8,887.1112 ETH, 25,267 MADx per ETH**, 50 days left, 0 raised, 0 backers, platform fee 5% on each investment, token address `0x6972370e1caAA3624F37D7e87C28e1089D00151f` (Arbitrum One), campaign owner `0x49cca67bad20470bd892f3841cef05c13d54a3c5`. The token (Arbiscan: MADDEX / MADx, `MyToken`, 0 holders, 0 transfers, nothing minted yet; source read via Blockscout) has an immutable `maxTotalSupply` of **224,573,096 MADx** and no sale logic; its owner is `0x49755F66C877040f8EF7F307263F74C352830149`, which is a different address from the campaign owner. Arithmetic: 8,887.1112 ETH × 25,267 = 224,550,638.69 MADx, which is 99.99% of the cap (22,457 below it), and the cap ÷ 25,267 = exactly 8,888 ETH. So the live campaign sells essentially the whole cap, which is 25.26% of the planned total supply of 888,888,888 MADx. **The 25,267 rate that earlier notes called an unsourced code comment is the live rate.** Earlier founder figures that do NOT match the campaign: 4,888 ETH goal, 56,000+ per ETH, and the 270M / 55,237 per ETH derivation (it exceeds the cap by 45.4M); all superseded. The founder also ruled that where the contract says 224 million, that is the proper limit. **Still open:** (1) the planned 888,888,888 total is about 4x the deployed cap, so the other ~75% needs a second or larger contract; (2) the Crystex sale contract was not read, only its page; (3) campaign owner and token owner are different addresses. Status: read from the live page and chain; the founder's own statement is that all terms may change.
- **Production deploys need the founder's explicit go-ahead — 2026-10-27.** In auto mode the permission classifier denied a production deploy of new code until the founder said so in so many words. Deploy previews freely; promote only on an explicit "deploy to production". The Vercel MCP returned 403 for this team; the REST API (`POST /v13/deployments` with `gitSource`, then `POST /v10/projects/{id}/promote/{deploymentId}`) worked. `gh` works over REST only (GraphQL 403), so open PRs with `gh api repos/…/pulls --method POST`.

- **Never quote a 60% MAD Shield figure.** The Shield is a 28.8% → 40% scale (founder, 2026-10-23); 60% is the creator-side VIP seat only. The engine's `SHIELD_RECOVERY_WHALE_PCT = 0.60` is engine-only until removed — reading the constant and calling it canon is how this branch got it wrong once already.
- **Presentations do not live in this repo.** Decks, data rooms, the Maths Engine Room page, collateral and brand art belong in `MADdegen/MADGambit-Presentation-Engine` (served at madgambit.io behind its guest login; `collateral/` and `brand/` are excluded from the deploy). The one exception is `verify/public/pitch/` — `components/main-nav.tsx` and `components/whitepaper-sheet.tsx` link to `/pitch/index.html`, so moving it means repointing those links first. Founder, 2026-10-26: *"leave mad-mpp-2.23 with just the MPP."* **Exception since 2026-11-09:** the madgambit.io site (`site/`) and the Data House page (`datahouse/`) keep their source here.
- **The Golden Ticket's 188K test is per market, never combined.** Three markets that **each** reach 188K volume — not 188K across three. The founder corrected exactly this misreading on 2026-10-23. And competitor volume figures are notional, counted on both sides of a trade; do not compare them with a MAD Gambit threshold until §3 says which volume it means.
- **CI tests the MERGE RESULT of a PR with `main`, not the PR head.** A test count in CI can include files that are not in your branch. On PR #145 the prediction was 379 and CI reported 389: `main` had gained `registrar-auth.test.ts` (6 tests) since the branch was cut. Reconcile a count against `main`, not against your tree, before calling it wrong.

- **`frontierPrices` uses log-sum-exp on purpose — do not "simplify" it back to `calculateDLLMSRPrice`.** The naive softmax overflows to `Infinity` past `q/b ≈ 709` (~851k shares at b=1200) and every price comes back `NaN`. Reproduced before the fix; regression-tested at 900k and 5M shares. The shared `calculateDLLMSRPrice` is deliberately left naive because it is canon-locked and serves the binary book, where `q` stays far lower.

- **"MAD Upshot" is the project's old name; it is now MAD Gambit (founder, 2026-10-23).** Do not blind-replace it: several occurrences are lineage phrasings (*"MAD Upshot to MADHAT's Gambit CardGame"*) where a mechanical swap produces nonsense, and MASTER itself quotes it in places as the banned term. Edit each in context. See §5.

- **A local test harness exists and has bitten its own author.** `lib/` transpiles to CJS and runs under a minimal vitest shim (~340 of ~390 tests run without `node_modules`). It once under-reported two passing tests because the shim lacked `.rejects`/`.resolves`, and a mutation check compared against zero instead of the baseline's own failures. When using it: compare against a baseline, and confirm a mutation actually applied before trusting "survived".

- **"The engine" is three engines, and only one of them is the leaky one — added 2026-10-23.**
  A session told to "unify everything into one engine" will reach for
  `verify/lib/gambit-game-math.ts` and find nothing to do, because the **maths** engine is
  already single with ~75 consumers, and the **satire one-liner** engine
  (`lib/satire-headline.ts#satirizeHeadline`) is already single and already called from the
  perp family route. The engine that is actually fragmented is the **$MADx ledger**
  (`lib/madx-web2.ts`, **9 importers**). Measure importers before concluding anything here;
  the fix is PART 0 §5 **T1**, and the reference implementation to copy is
  `market-book.ts#fill()`, not a new abstraction.
- **The `$MADx` token address is confirmed — 2026-10-26.** The founder confirmed
  `0x6972370e1caAA3624F37D7e87C28e1089D00151f` as the real `$MADx` (Arbitrum One). `0xb61ae772…fd18` is ORKx, a different ERC-20,
  and must not be cited as `$MADx` anywhere. This supersedes the 2026-10-23 note that said not
  to touch the address until one was confirmed. Blockscout shows the confirmed contract as
  verified, creator `0x4975…0149`, contract name `MyToken`, with no token record indexed, so a
  symbol/name check against Blockscout will not return MADx — do not take that as a mismatch.
  Blockscout needs a PRO API key for more than ~10 calls per session.
- **`app.crystex.app` is egress-blocked — added 2026-10-23.** The fair-launch campaign page is
  the founder's stated source for the real total supply, and no agent can open it: the proxy
  returns `EGRESS_BLOCKED`, not a 404, so retrying or rewording the URL will not help. Ask for
  the number; do not infer it from the 224,573,096 cap in the code, which is a *cap*, not a
  total supply, and is owner-modifiable. **Answered 2026-11-09:** the founder gave the numbers in
  chat — total supply 888,888,888, with 270 million purchasable in the sale (§3).
- **`satireMetrics().brandSafe` was never a safety gate — corrected 2026-08-27.** It computed
  `zLiarScore >= 60 && sentiment.intensity >= 0.3`, and Z-Liar ≥ 60 is SERIAL EMBELLISHER or
  TOTAL FABRICATION. So it **passed wild fabrications and failed measured, credible lines**: a
  juiciness bar wearing a safety bar's name, consumed by `app/api/satire-engine/route.ts` as
  `brand_safe` and described there as "fails closed". It did not. The maths is now
  `entertainmentGrade` (unchanged, legitimate, high-is-good); `assertionRisk` /
  `lowAssertionRisk` are the actual safety signals and **fail closed** on an empty or
  unscoreable line. `brandSafe` survives as a deprecated alias so no caller silently flipped
  meaning. **Do not "fix" the alias by pointing it at the safety signal** — that would invert
  the value under every existing caller.

- **The local-model roast tier cannot work on Vercel, and that is not a bug.** Ollama listens on
  the machine that started it; a Vercel serverless function cannot reach a desktop. With
  `OLLAMA_BASE_URL`/`OLLAMA_MODEL` unset the tier is simply off and the route degrades to the
  deterministic writer exactly as before. It is for local development and for a self-hosted
  deployment where the model sits beside the app. `lib/local-satire.ts` calls Ollama's HTTP API
  over plain `fetch` **on purpose** — `@langchain/community` ships a ChatOllama, but a new
  dependency means regenerating `package-lock.json`, which cannot be done here and breaks
  `npm ci` on every job.

- **`satirizeHeadline` must stay pure and deterministic — a model may never be called inside it.**
  It renders on the server and again on the client, so any divergence is a React hydration
  error. That is why the model tiers live behind route handlers and are fetched. This is stated
  in the file's own header and is easy to undo by accident.

- **`propagateTree` does not check that a node's edges sum to 1.** It computes whatever weighted
  sum it is handed, and its one caller — `app/api/v1/bayesian/tree/route.ts` — takes the tree
  from a **request body**, so a node totalling 0.8 returned a confident, meaningless number.
  `treeConservationError` now validates it at that boundary (2026-08-27). Paseome frontiers are
  conserved by construction instead, because DL-LMSR prices sum to 1 — keep it that way rather
  than adding a normalisation step later.

- **`octavian-mesh.tsx` does not exist.** Merged into `octavian-creature.tsx` (`compact`/`full` variants). Zoom, two-axis orbit, click-select, pop-out, mood system, shared state and the firefly swarm **all already ship** — don't rebuild them.

- **You can render a canvas component and LOOK at it. Do that before claiming it is fine.** `octavian-creature.tsx` was merged three times without anyone seeing it, and was drawing its node badges at 20px on the phone panel and **48px** in the pop-out, on ~20 nodes at once — the creature was behind a wall of its own grey labels, and no amount of reading the source made that obvious. The recipe, ~5 minutes end to end:

  1. `tsc --ignoreConfig --outDir <scratch> --target es2022 --module esnext --moduleResolution bundler --skipLibCheck lib/<deps>.ts` — emits JS even with type errors, so missing `@types` do not stop it.
  2. A harness `.html` with `<script type="importmap">` mapping `@/lib/x` → `./x.js`, importing the **real** transpiled modules. Copy only the `draw()` body from the component; never re-implement the maths, or you are reviewing a different creature.
  3. Serve it: `npx http-server -p 8899 <scratch>`. **This step is not optional** — Chromium refuses ES-module imports over `file://` (CORS), and the symptom is a silent blank page, not an error.
  4. `chrome --headless=new --no-sandbox --disable-gpu --no-proxy-server --virtual-time-budget=5000 --window-size=W,H --screenshot=out.png http://127.0.0.1:8899/harness.html`
  5. Read the PNG. Draw a 1px frame at the true canvas bounds and print a measured envelope figure per case, so the answer is a number and not an impression.

  `--no-proxy-server` matters: the agent proxy 403s `madgambit.io`, so **the live app cannot be screenshotted** — only locally-served harnesses. Do not go looking for a way around that again.

- **The repo's default branch is `The-MDC`, not `main`, and that quietly disables `.github/dependabot.yml`.** Dependabot reads its config from the default branch, so the `actions/checkout` v4 hold reasoned out on `main` is **not in force** — `The-MDC`'s copy has no `ignore` block. It also opens PRs against the default branch, which is why `The-MDC` carries a bump `main` has never seen (eslint 8→10, typescript 5→7, siwe 2→3, framer-motion 12→13) sitting on a tree that predates main's SIWE and market-book work. **Do not port that `package.json` to `main`**: the lockfile cannot be regenerated here and `npm ci` fails when the two disagree. Fix is one repo setting — Settings → General → Default branch → `main` — and only the founder can make it.
- **The build no longer runs migrations.** `next build` only; migrations are a controlled `npm run migrate:deploy`. Don't set `SKIP_MIGRATIONS` on Vercel.
- **The `$MADx` transfer vulnerability is FIXED.** A stale-tree review reported it open; all seven `madx` routes use `lib/madx-route-auth.ts`. **Do not re-fix it.**
- **The `.agents/` swarm verdicts are static-only.** All four 2026-07-01 milestones returned CLEAN, but every shell command in that run timed out — nothing was ever executed.
- **Placeholder stubs — do not restore:** `lib/auth/siwe.ts`, `app/api/session-keys/*`, `SessionKeyManager.tsx`, root `middleware.ts`. Do **not** re-add `ai-backend/.../auth.py` — it forks a second auth path.
- **Next 16 renamed `middleware.ts` → `proxy.ts`.**
- **Creator Ladder (28.8/40/60% by status) is canon**, not the flat 40% — founder sign-off 31 Jul 2026, recorded in `verify/lib/node-registry.ts`, implemented as `CREATOR_LADDER`.
- **Octavian's origin is Google AI Studio lineage, not Vercel v0.** Zero v0 fingerprints anywhere; three `metadata.json` files carry the AI Studio app-builder schema. Unverified only because v0 chats and `The-MDC/v0-open-in-v0-023b047d` were unreachable — to close it, start a session with that repo as the initial source and diff against `octavian-creature.tsx`.
- **Compliance:** the mechanics stay, the clinical neuroscience framing stays out of anything user- or investor-facing. Internal docs may name them plainly; decks and marketing may not.
- **Bulk env-var export is `vercel env pull`, not a browser extension.** Evaluated
  `tushgaurav/vercel-env-variables` (Chrome MV3) and rejected it. It reads the raw Vercel session
  cookie and calls undocumented internals (`vercel.com/api/v9/projects/{name}`, then
  `/api/v1/projects/{name}/env/{id}` per var) rather than the public `api.vercel.com`. Its
  `background.js` returns that session token from a `chrome.runtime.onMessage` listener with no
  sender or message validation, and `console.log`s the cookie on startup. Use
  `vercel env pull .env.local` and `vercel env ls` — supported, CI-safe, and `env ls` also shows
  which environment each var belongs to. See the `vercel-system-env-and-cli` skill.
- **Env-var confusion is usually provenance, not value.** `DATABASE_URL` is injected by the
  **Vercel Marketplace Neon integration**, which provisions the database inside a *Vercel-managed*
  Neon account — so the personal Neon API/MCP credentials list **zero projects** even though
  production connects fine and all migrations are applied. Typing the var by hand reports "already
  connected" for the same reason. Do not conclude from an empty Neon project list, or from
  demo-fallback code paths, that the database is unconfigured: read the build log, which prints
  `connected to Postgres` and the migration ledger on every deploy.
- **Morpho / Aerodrome:** no such repos. Morpho returned zero across ~190; the Aerodrome lookup needed approval and never ran.
- **The repo now lives at `The-MDC/MAD-MPP-2.23`** (transferred by 2026-08-22; it was
  `MADdegen/`). The old remote still works by redirect, and agent sessions may still be *scoped*
  to `maddegen/mad-mpp-2.23` — so GitHub tool calls should use owner `MADdegen` while PR links
  resolve to `The-MDC`. **Worth retrying `The-MDC/mad-gambit-ui`** now: it was blocked as a
  cross-tier add, and the transfer may have removed that barrier. It may simply *be* the
  phone-frame UI, which would make most of Workstream C4 redundant.
- **Two Part II facts went stale within a week — reconcile before trusting them.** PR #108
  collapsed CI to one job, path-filtered `placeholder-guard.yml`, and downgraded
  `actions/checkout` **v6 → v4** (Part II.4 still says v6). PR #131 **re-enabled production
  deploys from `main`**, contradicting Part II.3's *"`main` does not auto-deploy"*. Both landed
  while CI was not running, so neither was gate-checked.
- **Session close-outs live at `docs/THREAD_CLOSEOUT.md`** — one file, overwritten each time.
  Read it at the start of a session for where the last one stopped; write it at the end via the
  `close-thread` skill (fail-safe instructions in `CLAUDE.md`). Durable content still belongs
  here in MASTER, not there. **Sessions that close in parallel share that one file** — the second
  to close carries the first's open items forward into it. On 2026-10-23 two threads each wrote a
  close-out (the second as a topic-suffixed sibling, `THREAD_CLOSEOUT_<topic>.md`); folding the two
  back into one, and correcting what had gone stale in each, is the work a sibling file costs.
- **`master-maths/` is the second client, not an abandoned experiment.** Three independent lines of
  evidence: `verify/lib/gambit-game-math.ts` *names its own origin in its header* as a port of v1.7
  Kotlin `GambitMath.kt` (`com.example.math`) — both carry `calculateConviction`,
  `calculateDeltaLimit`, `calculateShieldPayout`, `getLunarPhaseMultiplier`,
  `calculateDLLMSRCost`, `garchUpdate`. The palettes are **byte-identical** (`0xFFFFD700` /
  `0xFFB8860B` are `gold: "#ffd700"` / `goldDim: "#b8860b"`). And the Compose screens map 1:1 —
  `KaitoTerminalScreen` → the KAITO bar, `MadShieldScreen` → MAD Shield, `AuctionScreen` → the
  ZEITGEIST slot auction, `PersonaSettingsScreen` → FIVE FACES, `DataHouseScreen` → the datahouse
  fold, `AuthScreen` → LOGIN/SIGN UP. **The gap is narrow:** the Compose `api/` package is two
  files (Gemini + RSS) and has no backend of its own. Workstream C above.
- **`master-maths/` is nested, and must stay nested.** Both trees defined `app/` — the Android
  module sat exactly on `app/page.tsx`. That collision is *why* commit `8c7a195` superficially read
  as a replacement rather than a deletion. Nesting removes it permanently: `settings.gradle.kts`
  resolves `include(":app")` relative to itself, so the Gradle build is unaffected. Do not hoist it
  back to the root. (`rootProject.name` was the Android Studio default `"My Application"`; now
  `"Master Maths"`.)
- **`--exclude-detectors=lob` in `secret-scan.yml` is a detector collision, not a suppressed
  finding.** TruffleHog's Lob detector matches `(live|test)_[a-zA-Z0-9]{35}`; Foundry's convention
  produces exactly that shape — `function test_DestroyedSubjectCanNeverBeReRegistered()` is `test_`
  + 38 alphanumerics. It reported five "verified secrets" on the restore PR because that was the
  **first scan ever to see those files** (the scan is diff-scoped, and they predate the gate).
  Lob is a vendor this repo has no dependency on, so it cannot produce a true positive. Every other
  detector stays live. Do not "fix" this by renaming test functions.
- **Nothing is removed from a route without the founder's explicit go-ahead — added 2026-11-09,
  from the 2026-10-23 engine-room close-out.** The founder's words: *"i never gave permissions of
  any kind for you to remove anything."* PART 0 §5 T1 applies the same rule to the ledger routes:
  fix what a route does, never delete or relabel the route itself.
- **A search for a repo's name does not find code that was folded in from it — added 2026-11-20.** `tools/card-art/` came from the prototype `MAD-Card-Art-Generator`, but its files do not contain that name, so a code search for the name returned nothing and a session wrongly told the founder the generator was not in the repo. List the tree (`gh api "repos/The-MDC/MAD-MPP-2.23/git/trees/main?recursive=1" --jq '.tree[].path'`) and read Workstream E before saying a prototype is, or is not, in the repo. GitHub code search is also limited to 10 requests a minute and is not exhaustive.

---

## PART I — CHRONOLOGY

Lightly detailed. Dates are from document headers or git history, not inferred.

### 2024 — origins (fully superseded)
- **2024-09-30** — Founding MDC/MADdegens whitepaper. Solana, 6,666 "Megalomaniac" NFTs. Later migrated CrossFi → EVM.
- **2024-11-23** — Original brand guidelines (Crimson/Jet Black/Metallic Gold, "MAD Upshot"). Superseded.
- **2024-11** — $MADx v1.0 concept: 1,000,000,000 supply, ERC-1155, Base L2, 2–5% fee. All four values later changed.

### 2025–early 2026 — the plan that didn't ship
- **2025-12-09** — Strategic investor offer: $2.4M–$3M seed ask.
- **2026-01-20** — "Version 3.0 FINAL" spec trio (game spec, tokenomics, NFT design): flat 40% community model, "TeaBag" 60% loss protection, Base L2. Entirely superseded.
- **2026-01-26** — Claude Code Master Implementation Guide v5.0: Prisma + NestJS + Privy. Never built.
- **2026-01/02** — Tokenomics v1.5: renamed MAD Gambit, moved to Arbitrum, fixed 888,888,888 supply, fee 2.88%, shield 40%.
- **2026-02** — Whitepaper v1.8: fee raised to 4.88%, shield 40–60%.
- **2026-02-26** — VC stress-test ("Shooting Holes in My Thesis"): 4 reviews, 3 PASS / 1 FAIL.

### 2026-03 — the numbers get locked
- **2026-03-05** — Founder's Golden Ticket supply corrected 888 → 2,488.
- **2026-03-19** — Kalshi raises $1B at $22B valuation; cited throughout as urgency driver.
- **2026-03-20** — **Canonical numbers locked**: 1.88% fee, 28.8% community/Shield, 40% creator share, 888,888,888 fixed supply, $1M–$2M seed at $12M pre. Pitch deck v1.2 (18 slides) + Hi-Fi PAD2. A ~17-document data-integrity audit lands the same day.
- **2026-03-22** — GitHub capabilities audit: 91 repos inventoried across The-MDC + MADdegen. Mostly unbuilt wishlist.
- **2026-03-25** — MAD Gambit LLC filed (New Mexico).

### 2026-04/06 — consolidation and a dead end
- **2026-04-05** — the retired `CANONICAL_NUMBERS.md` last updated. It was the numeric source of truth until 2026-11-18, when the maths file took over.
- **2026-06** — Android/Kotlin (Jetpack Compose) client era, ~70 Compose files, no WebView. **Dormant, not abandoned** — corrected 2026-08-18. It survives as `master-maths/` and is a genuine second client of this product: the web maths is a *port of its* `GambitMath.kt`, the palettes are byte-identical, and its screens map 1:1 onto the shipped web features. Evidence and remaining work in Part 0 §7 and Workstream C.

### 2026-07 — the current app takes shape
- **2026-07-01** — Multi-agent swarm run (`.agents/`): 4 milestones — SIWE auth, `MADShieldVault.sol` + Foundry tests, concierge wiring, local Gemma endpoint. All returned CLEAN verdicts. **Caveat: every shell command in that run timed out on permission prompts, so all four were _statically reviewed, never executed_.** Treat the verdicts accordingly.
- **2026-07-05** — Vercel production found 3 commits stale hours before an Outlier Ventures demo. Fixed.
- **2026-07-10** — Chain choice locked: Arbitrum Nova (gameplay) + Arbitrum One (Shield vaults, $MADx).
- **2026-07-11** — PR #6 (NFT card art), PR #7 (ultra dashboard) merged.
- **2026-07-13** — Seed ask signed off $1.24M–$2.48M @ $12M pre. Grok falsely claimed `MADStaking.sol` complete; it wasn't yet.
- **2026-07-15** — **Main-overwrite incident**: `main` briefly replaced with ~48 placeholder files, recovered from another branch. This is the origin of the `placeholder-guard.yml` CI gate.
- **2026-07-21→25** — PRs #20–#30: `MADStaking.sol` and `MADMarketFactory.sol` actually ship. Theme routing splits into `/preview` and `/mpp2.23`. Guest Basic-auth gate added.
- **2026-07-24** — Dopamine hub ships at `/preview` (PR #23), 73 vitest tests. On-chain $MADx found deployed with a **mutable, mint-on-purchase** supply — conflicts with the fixed-888,888,888 canon. Still unreconciled (see Part II §9).
- **2026-07-25/26** — `MASTER_MATHS_AND_ALGORITHMS.md` consolidated (Shield/Vulkan/GARCH docs reduced to redirect stubs). CI gates added; `SECURITY.md` + `SECURITY_LAYERS.md` written.

### 2026-08 — reconciliation, near-disaster, and the current line
- **2026-08-05** — **ADR-008 accepted**: `pg` Pool + Route Handlers settled as the only data pattern; `@neondatabase/serverless` explicitly rejected. Marked *"Settled. Do not reopen."* Five Faces + Zeitgeist product sheets finalized.
- **2026-08-06** — Perp families ship (PRs #57→#60): Five Faces, Zeitgeist, Perpetual Epiphanies, `MADPortrait`/`MADPortraitKeyRegistry`, slot auction.
- **2026-08-07** — Commit `8c7a195` ("standardize AI persona and configure Gemini") **accidentally deletes `verify/`, `contracts/`, and all CI** — 307,305 deletions.
- **2026-08-09** — PR #66 restores the app.
- **2026-08-10** — Neon database hits free-tier quota ceiling; compute suspended. Data intact.
- **2026-08-11** — Audit finds prod serving a stale commit, prod DB schema-less, `NEON_PROJECT_ID` a literal placeholder.
- **2026-08-12** — PR #72: full-stack reconciliation + new Vercel project standup (`VERCEL_PROJECT_SETUP.md`). Same day: #73 (manual prod deploys), #74 (dark theme + Blob portraits), #75 (SafeERC20, 3 open routes closed), #76 (ERC-2771 gasless relayer), #77 (`MADDisputeVoting.sol`).
- **2026-08-13** — O-V Conviction State Node HUD shipped.
- **2026-08-14** — The Octavian visual becomes a *living* mesh. Lineage: a 2026-07-13 Three.js/R3F/WebGPU "Master Octavian" experiment (Vulkan-derived pipeline notes, shader + bundle optimization) → the 2D-canvas `octavian-mesh.tsx` shipped 2026-08-07 in PR #63 → `72dccda` static high-fidelity orb → `fb73122` two-axis weave → **`11b8a6f` the living-mesh moment**: a three-tier pointer-driven mood system (idle cool topaz/emerald/cyan → agitated yellow/green/blue → yellow/orange/red, fastest spin, pitch tipping away as if not wanting to be bothered), decaying back to idle on its own. The palette layering is explicitly modelled on **cephalopod chromatophore-over-iridophore skin** — cool/structural at rest, pigment-dominant when agitated — not an arbitrary colour pick. `bb99269` then merged both visuals into one engine. Note: no trace of this originates in the O-V deck repo; it is native to this codebase.
- **2026-08-14** — PR #80 merged (O-V HUD + removal of stale docs describing a rejected data layer). Neon project split resolved to a concrete cause: **three** live Postgres databases under one integration, needing a founder-run merge (Part II.5). Migrations removed from the Vercel build in favour of a controlled `migrate:deploy`; `main` auto-deploy disabled; two advisory AI review gates added via gh-aw.
- **2026-08-16** — This consolidation; frontend QOL benchmark and Chainlink VRF audit (Parts III–V). Later the same day: PR #91 merged (Octavian cephalopod creature + CI fixes), then the session handoff, the maths master, the engine-room formulas and the deck lineage were all folded in here as PART 0, Parts VI–VII and Appendix A — leaving this as the single planning document.
- **2026-08-18** — Restore/convergence handoff folded in rather than filed beside this document (§7, Workstream C, the 2026-06 correction). Three stale facts fixed: the migration count (14 → **15**, so the Neon merge is `0016`, not `0015`), the Kotlin client's status ("abandoned" → dormant second client), and the absence of any CI gate over `master-maths/`. **Part VIII added** — the hosting-platform audit, whose finding is that Vercel coupling is one 44-line file, one import and three cron entries. **Same day, decided: stay on Vercel + Neon.** The audit established optionality, not a verdict — it never found a reason to leave, and hosting cannot be migrated while Actions is refusing to run jobs. Part VIII becomes a contingency plan with named reopen triggers.
- **2026-08-22** — PR #105 merged (`2d53a7d`). Repo transferred to **`The-MDC/MAD-MPP-2.23`**. PRs #108 (CI collapsed to one job, guard path-filtered, `checkout` v6→v4) and #131 (production deploys re-enabled from `main`) also land — **all three merged with CI not running**.
- **2026-08-24** — Close-out mechanism added: the `close-thread` skill plus `CLAUDE.md` as an independent fail-safe, writing to `docs/THREAD_CLOSEOUT.md`. **Actions recovered the same afternoon (~16:18 UTC)** after eight days down, leaving three ungated merges and a set of permanently-`queued` orphan runs behind it. `workflow_dispatch` added to `placeholder-guard.yml`, because #108's path filters meant the pathspec fix from #105 could not be exercised by any docs-only change — it was merged to `main` and had still never run. **That edit touched the workflow file, which is itself in the path filter, so the guard triggered and validated its own fix: `Placeholder guard passed ✓`, run 32750369469. The pragma check executed for the first time in the repo's history.**
- **2026-08-26/27** — The engine gets a real book. **PR #139 merged**: `verify/sql/0016_market_book.sql` (`market_book`, `market_prices`, `ALTER TABLE bets` + shares/cost/fee/price_after), `verify/lib/lmsr-book.ts` (pure and isomorphic — the same `quote()` runs in the client preview and the server fill), `verify/lib/market-book.ts` (the `pg` layer; `fill()` is one transaction: `SELECT … FOR UPDATE` → re-price against the locked row → `spendWithin` → book → `bets` → `market_prices` → write back `markets.yes_odds/no_odds`), `spendWithin` added to `madx-web2.ts` so a debit can join a caller's transaction, real SIWE sign-in (`lib/siwe-client.ts`, `auth/session`, `auth/logout`), and `game-context.tsx` switched from `useState(8888)` to the real ledger behind a `creditsSource: "live"|"demo"` flag. **PR #143 merged** (`18216a0`): the Z-Liar Sentinel becomes a real Gemini call with the persona extracted to `lib/madhatr-persona.ts`, the money path starts honouring `PAUSE_GUARDIAN`, `TRADEABLE_FAMILIES` becomes one exported source of truth, and complaint resolution moves off "any signed-in wallet" onto a fail-closed registrar credential. **PR #152 merged**: every agent persona consolidated under MAD-Gambit-Concierge.
- **2026-08-26 → 08-28** — PRs #142–#145. Perp deck made interactive; Z-Liar band ladder and Scandal readout de-drifted onto the engine; `brandSafe` found to be a juiciness gate wearing a safety gate's name and split into `entertainmentGrade` / `assertionRisk`; a local-model (Ollama) roast tier added with zero new dependencies; **the Paseome** (perp families 7 Foresight & 8 Hindsight) designed, researched and shipped as maths + a live frontier route; a mutation audit found eleven unguarded canon constants and closed them; and the **fee waterfall corrected on founder sign-off** — community 28.8% is of NET, not gross.
- **2026-10-23** — Founder confirms "MAD Upshot" is the project's old name (now MAD Gambit) and names the Paseome's thesis **"Certain-UnCertainty"**. Rename scoped (§5), not yet applied. Same day, the creator profit share is settled: **creators 28.8% → 40%; 60% is a VIP share limited to 4,888 seats.** The 28.8% base rung is confirmed correct; the code's uncapped traction route to 60% now diverges from canon (§3, §5).
- **2026-10-23** — `0xb61ae772…fd18` read on-chain and **eliminated as `$MADx`** — it is "Serpentine Orkain"/ORKx (§3, PART II §9). The Crystex campaign page, the founder's stated source for the real total supply, is **egress-blocked** from the agent container. The "one engine" requirement gets a measurement rather than an opinion: maths is single (`gambit-game-math.ts`, ~75 consumers), the satire one-liner engine is single and already reaches the perp family route, and **the $MADx ledger is not** — `perps/convict`, `faces/stake`, `zeitgeist/auction` and `shield/opt-in` all move or promise value without touching it. Now PART 0 §5 item **T1**.
- **2026-10-23 (later)** — Paseome authorship and name settled: an **open conviction market** that creators author, with the platform offering a smaller share of trees and no creator cut (`paseomeFeeSplit`); official name **"The Paseome: Certain-UnCertainty"**, Foresight/Hindsight demoted to internal labels. **MAD Shield confirmed as a 28.8% → 40% scale** — this branch's earlier "deliberate 28.8/40/60 parallel" note was wrong and is corrected; the engine's 60% Shield rung is queued for removal pending confirmation. Gossip-Cop v1.2 and Perpetual Epiphanies v1.1 sheets added to `docs/` from Drive; the Paseome artifact (v1.2) republished and copied to `docs/product-sheets/PASEOME_ARTIFACT.html`. PART VI caught up with the code: the six-tier staking table (stale since 31 Jul) replaced by the eights ladder; creator ladder, VIP seat cap, community-of-net and a §2b for the Paseome's maths added. Engine: `VIP_PROFIT_SHARE_SEATS` (4,888) / `VIP_PROFIT_SHARE_BPS` / `vipSeatAvailable` pinned, not yet enforced.
- **2026-10-26** — Golden Ticket decisions (founder, 2026-10-23) recorded: supply **4,888** = the VIP seat pool, minimum conversion **2,888**, three markets **each** ≥ 188K to qualify, creator scale's middle steps still being set (§3, §5, PART VI §13 item 9). The madgambit.io **Maths Engine Room** (`MADdegen/MADGambit-Presentation-Engine` → `maths-engine-room.html`, plus its identical duplicate) brought to canon in that repo's PR #8 — Shield scale with tier caps wired to the engine's premium dial, creator scale + VIP seats, community of net. The **Engine Room section (09)** of the data-room decks brought to canon in the same pass: the Live Dataroom index, `verify/public/pitch/index.html`, `verify/public/pitch/madhats-gambit.html` and the Data House `madhats-gambit.html`. Same day, **presentations moved out of this repo** (founder: the Presentation-Engine repo is where presentations live; this repo keeps the MPP): the eight `docs/collateral/` files and the three `docs/brand/paseome/` hat images now sit in `MADdegen/MADGambit-Presentation-Engine` under `collateral/` and `brand/paseome/` (PR #8, kept out of the madgambit.io deploy by `.vercelignore`). `verify/public/pitch/` stays — the app's nav links to `/pitch/index.html` (§7).
- **2026-10-27 (night)** — Repo hardening and CI triage. 19 failed runs this week, three causes: (1) 5 Dependabot security jobs on the vendored OpenZeppelin `package*.json` → manifests removed (#169 for `main`, #170 for `The-MDC`); (2) CodeQL Advanced on `The-MDC` failing at the java-kotlin autobuild and duplicating default setup → workflow removed (#170); (3) `main` red on its own push (the 155 type errors, fixed by #169) and 10 Dependabot PRs red on a stale `The-MDC` base (`TS5108 target=ES5`), now closed except #160, asked to rebase. `npm audit` 21 → 4. #155's merge into `main` removed `docs/collateral/` (Live Dataroom index, decks, Engine Room PDF) and the Paseome brand images, apparently by accident.
- **2026-10-26/27** — VC-demo push. Production unblocked on team `MAD-MPP` and promoted (`e193506`, `mad-mpp-2-23-two.vercel.app`) after Hobby's daily-cron limit was met. On `claude/demo-open-markets` → **PR #169** (`claude/demo-into-main`): the open-market floor (Prediction + Paseome conviction create/bet/cash-out, search/sort, creator earnings), the `/beta` private-beta front door with "~ Creator Sign-in ~", the founder's updated logos, the MADHAT'r knowledge base (`content/madhatr/knowledge.md`), the fix for `main`'s 155 type errors, and the anti-scrape layer (PART II §6, layer 9). Branch audit: 31 branches fully merged and 39 out of date, all to be deleted by the founder (§3; agents are refused), 0 files newer on any branch than on `main` (§7); the repo's default branch found to be `The-MDC`, not `main` (§3). `madgambit.fun` DNS records specified (§4). Evening: the founder's pitch notes reconciled to the engine — every worked number pinned in `lib/pitch-canon.test.ts` (22 tests), staking clout clamped to 0–200, `DECK_COMPOSITION` added, the MADHAT'r knowledge base, the four in-app decks and the whitepaper sheet corrected (creator 28.8–40%, community of net, old name, TeaBag), and the pitch claims the code does not yet back listed in §3.
- **2026-11-09** — **Production consolidated.** `main` @ `1bcea24` deployed by Git source and promoted itself: #195 (Dependabot #180–#185 and the brand work), #196 and #197–#207, none of which had been live. `main` became the default branch. Logins: the creator list is unchanged; the admin suite and the NIM concierge stay off until the founder runs `set-vercel-env.js`.
- **2026-11-09** — **One repo.** The founder retired the private `MADGambit-Official-MMP`. Its remaining work (the madgambit.io site, the Data House page, `tools/card-art/`, the site fee test, Workstreams D and E) was folded into `MAD-MPP-2.23`, now the only code repo. Funding asks and one team member's profile detail were left out of the public copy.
- **2026-11-09** — **`$MADx` supply — the founder answers.** *"MADx total supply is 888,888,888 but only 270 280million in the token sale will be purchaseable."* Total supply is **888,888,888** (canon stands); **270 million** is purchasable in the sale (30.4%) — the message read "270 280million" and the founder confirmed 270 the same day. The founder's chat answer replaces the Crystex page as the source (PART 0 §4, struck). New conflict recorded in PART 0 §3: that figure exceeds the 224,573,096 cap the deployed contract carries and the beta ledger enforces.
- **2026-11-09** — **How a VIP seat is obtained — the founder answers.** *"VIP seat is obtained by purchase of a golden ticket (NFT), this campaign is for open beta launch."* A seat is **bought**, as a Golden Ticket NFT, in the open-beta-launch campaign: the "bought, earned or granted" question (PART 0 §3, PART VI §13 item 9) is answered. Not settled by it: whether a purchased ticket is the seat or still converts through the three-markets-each-≥188K test, the price and sale mechanism, and whether `CR8TR` traction still reaches 60%. Code today has only a local-state *claim* button for the ticket.
- **2026-11-09** — **Close-out-only items folded into MASTER.** The two 2026-10-23 close-outs were merged into the one `docs/THREAD_CLOSEOUT.md` (#177, 2026-11-02); the open items only they held now live here — **Workstream CF** (PART 0 §5, CF1–CF11), two PART 0 §3 rows (the `config-drift-checker` question and the held satire batch POST), the Paseome open questions on its §5 row, the Blockscout-limit and MCP-flakiness rows in §6, the no-removal rule in §7, and the Y3 volume cross-check at PART VI §13 item 6. The close-out now points here instead of restating them.
- **2026-11-03** — **Repo roles set by the founder** (PART 0 §1): `MAD-MPP-2.23` takes all working changes and feeds Vercel and Supabase; `MADGambit-Official-MMP` stores the official production build.
- **2026-11-03** — **Tech-debt register** (PART 0 §5, Workstream TD): 18 items scored across the repo, Supabase and Vercel. The biggest finding: the default branch `The-MDC` is 177 commits behind `main`, so Dependabot and code scanning report on stale code and Dependabot's upgrades (#180–#185) never reached `main`. The two Vercel projects named `mad-mpp-2-23` are already merged in code: the old `madgambit` copy's last builds are ancestors of `main`, so retiring it loses nothing.
- **2026-11-03** — **Admin suite deployed; two gate defects fixed.** #189/#190 merged as `44312bf` and promoted to production (the CLI deploy had landed staged). Verifying it found `/admin` 404'd by the scanner tarpit and the `daily-log` / `memory-weekly` crons 401'd by the guest gate, both fixed in #191 with a cross-check test. The admin suite switches on once `set-vercel-env.js` is run.
- **2026-11-02** — **Admin suite, live-agent defense, first-line support and the beta programme** (`claude/admin-suite`). Master + subordinate staff sign-in (scrypt, HMAC cookie, roles master/admin/support/dev/viewer, company email only); `/dashboard` gated; a reporting station with Markdown/text/PDF/CSV export; a once-a-minute MoE ticker poll of analytics + markets; a self-learning insights engine (learned baselines, feedback-weighted recommendations, skill acquisition) with a weekly report that also scans OSV, the GitHub Advisory Database, CISA KEV and maintainer feeds for proven security upgrades; agent defense (kill switch, circuit breaker, per-client threat scores and bans, injection and canary screening) and a trade guard against bots and quant abuse; first-line triage and tickets with separate user/dev/staff lanes; closed → open → GA beta with invite codes, waves and a signup shield (proof of work, time trap, honeypot); the MADHAT'r's threat colour (green/yellow/red), Support and Knowledge base buttons, slash-command skills, an evolving personality, tiered memory (48 h users, 7 days staff/VIP, logged before the weekly dump) and the information market's daily platform and user logs with a warehouse load; an agentic-trading root and a per-profile assistant stub locked to onboard agents. Knowledge base grew to 60 topics, including a plain-English school for the maths (PART VI §1–§13), perps, signals and the lunar layer.
- **2026-11-18** — **Supply ruling and the market-type coverage audit.** Founder: 888.8M is Total Supply and 224.6M is Sale Supply, together and labelled everywhere; the allocation donut and table are a design allocation (PR #234; see the "Third round" note in the register). Same day: deep dive across Drive, Gmail, transcripts, artifacts, the repo and the org's repo lists for every canonical prediction and conviction type; 23 types tabulated (4 built, 5 partial or demo, the rest label-only, contract-only, spec-only, prose-only, mock or missing), the 90-day research turned into nine platform changes, and S19 added with the founder's structure rules (modular, API'd, own container preferably, no single part able to take the platform down, the 20 items applied). A Year 1 to 4 fee model (a method and three scenarios, not a forecast) is in the next section; none of it is in a deck, and D7 is decided: wait for beta data. Nothing in S19 is built yet.
- **2026-11-18** — **The maths is one file.** Parts VI and VII moved out into `docs/maths/MAD_GAMBIT_MATHS_ENGINE.html` (PR #237): twenty sections, with the new maths as §14 to §20, the market classifier corrected to eight types, §13 rebuilt from the rulings, and eight tested libraries behind the new sections (none wired). The founder's instruction overrides the old rule that maths lives only in this file. The code is still the authority.
- **2026-11-19** — **The maths, built and audited.** M1 to M7 as eight tested libraries (94 new tests; the full suite 1,344 passed), a 36-check independent numerical validation, a code review (3 correctness findings fixed, 4 left) and a maths audit (information-edge selection of a book-priced Shield; roll cash conservation; a tighter loss bound under the proposal). MASTER Parts VI and VII became pointers; `CANONICAL_NUMBERS_2026-08-19.md` was deleted and every reference repointed. The live presentations (data room, conviction deck, IP sheet, home, presentations index, Engine Room) were corrected on The-MDC/MAD-Gambit-Site #1 (merged); Presentation-Engine #9 retired its two Engine Room copies and #8's conflict was resolved (both merged). The Claude Docs artifact "The 20 Sections of Maths" and the IP Sheet artifact were updated. The founder made the repo private (Vercel Hobby now refuses to deploy it).
- **2026-11-10** — **The MoE is now NVIDIA Nemotron 3 Nano Omni (30B-A3B), with a fallback.** `lib/nim-chat.ts` gained `NIM_FALLBACK_MODEL` (tried when the primary fails, times out or answers nothing; a failed primary is skipped for 2 minutes per server instance), `NIM_TIMEOUT_MS`, `NIM_THINKING` and `NIM_THINKING_HEADROOM`, and a per-call `thinking: "off"`, used by the satire roast (strict JSON: with thinking on, the model spent the whole budget reasoning and returned nothing), the Octavian quip and the ticker caption. Checked live against the hosted model, primary only: concierge, quip, ticker caption, roast, weekly narration, agent and admin assistants all answered (1 to 8 s). Production env (Production target only, by the founder's choice): `NIM_API_KEY`, `NIM_BASE_URL`, `NIM_MODEL=nvidia/nemotron-3-nano-omni-30b-a3b-reasoning`, `NIM_FALLBACK_MODEL=nvidia/nemotron-3.5-bolt-e4b`, `NIM_TIMEOUT_MS=12000`, `NIM_THINKING_HEADROOM=700`. **`nvidia/ising-calibration-1.5-31b` is listed on the hosted API but never answered (170 s timeouts on every request form), so it is not used.** The founder's HF bucket `madDegen/Ising-Calibration-1.5-31B-GGUF-bucket` holds NVIDIA's original BF16 safetensors and the Omni BF16 GGUF with its mmproj; nothing in the app reads it. Not done: agent onboarding (`lib/agentic/onboard.ts`) was not exercised against the new model. **Trap found the same day:** the Vercel project `mad-mpp-2-23` is now Git-linked to this repo with its verified-commits setting on, so a plain `git commit` pushed to a PR branch gets a BLOCKED Git deployment and two red Vercel checks (`Vercel – mad-mpp-2-23`, `Vercel Deployments – MAD-MPP`). Commit with `node C:\mdc\tools\signed-commit.js` (GitHub-verified) instead; a code fix will not clear them.
- **2026-11-09** — **Paseome 3D graph thread closed.** #179 (11-02) and #196 (11-05) are merged; production deployment `5c5c41e` (11-06) carries both and its uploaded source includes the new files; the two merged branches are deleted; `THREAD_CLOSEOUT.md` carries the thread. **Restored the 2026-11-04 line below:** it was dropped from #196 when `main` was merged into its branch, and the hydration fix, the smoke test and the Engine Room item lived only there. Not yet looked at: the graph on the live site at phone width (needs a guest login). Same day, the sale arithmetic was traced: the only rate in the repo is `25,267 MADx per ETH` (a code comment), on-chain `maxTotalSupply` is 224,573,096 and `totalSupply` 0, and 224,573,096 ÷ 25,267 is exactly 8,888 — see §7.
- **2026-11-04** — **Paseome 3D graph, follow-ups to #179 (merged as #196, 2026-11-05).** The graph is now also on the Paseome desk (`/open-markets/[id]` → *Show the tree in 3D*): `snapshotFromMarket` (`lib/paseome-graph.ts`) turns the market's own DL-LMSR book into a frontier, labelled **DEMO FLOOR**, and it redraws when anyone trades without throwing away the viewer's zoom. Hub and desk share `components/paseome-graph-lazy.tsx` (code-split, near-viewport gate, error boundary). One-sided graphs are framed on their own cluster (`center`). `verify/scripts/paseome-graph-smoke.mjs` (`npm run smoke:paseome`) drives headless Chrome/Edge at 393px with no new dependency — **local / preview only, not in CI** (CI has no browser, server or guest login). **Fixed the `/preview` hydration warning** (not from #179): `EqualizerStrip` in `seiko-dopamine-hub.tsx` seeded its 44 bar heights with `Math.random()`, so server and client HTML differed on every load. The *3D Paseome graph* item that was listed as unbuilt came from a pasted screenshot of an earlier thread's question card — it was never saved in this repo or in `maths-engine-room.html` (that page has no Paseome text) — so it is **recorded as built here only**.
- **2026-11-01** — **The Paseome in 3D.** Interactive node-link graph of both frontiers on the premiere hub, under the Certain-UnCertainty carousel (`om-hub.tsx`): `components/paseome-graph.tsx` (shell: fetch, empty states, details, node list) + `paseome-graph-scene.tsx` (WebGL, `three`/R3F/drei already installed, no new dependency) over the pure `lib/paseome-graph.ts` (+ 25 tests). Fed by `GET /api/v1/paseome/frontier`, one call per side; labelled **DEMO DATA** because the route serves seeded branches (`source: "demo"`) — only an explicit `"live"` earns LIVE. A missing figure is an em dash, never a zero; a route failure draws nothing.
- **2026-11-20** — **Handoff written; the card art generator found already absorbed.** #238 (one maths file; four legacy maths docs deleted; `ENGINE_URL` repointed to the live Engine Room), #239 (four-tier staking ladder in the decks) and #240 (the founder's fee and tier rulings) are merged. `docs/THREAD_CLOSEOUT.md` was rewritten as the handoff, with the whole outstanding list by who can act, the repo skills each item needs, and the failures. The founder asked for the card art generator to be coded into the codebase: `tools/card-art/` already exists (#209, 2026-11-10) as an offline tool, so the work is steps CA1 to CA5 (Workstream E) and one founder decision (PART 0 §3). **Revised 2026-11-30:** work continues purely in Claude Code; the handoff's instructions aimed at Hermes were removed. Nothing was deleted: the Hermes profiles and builds and the MADHAT'r concierge material stay, and the MADHAT'r concierge stays a Hermes build.
- **2026-12-01** — **A bug hunt, card art CA1 to CA4, and GAFFE-O-MATIC.** Three branches, none merged: `claude/hunt-fixes` (six money-path and robustness fixes, Workstream H), `claude/card-art-ca1-ca4` (Workstream E) and `claude/pinball-gaffe-o-matic` (the MADHAT'r roast pinball with server-verified scores, Workstream P). The 2025-10-04 Dev Scope was reviewed against this file (Workstream U); new founder decisions are in §3. The QA Bug Hunter plugin was enabled on the account but could not load mid-session, so the hunt was done by hand.
- **2026-12-01** (later) — **The GamBits economy, the bug bounty and the P2P market; the three PRs opened.** PRs #242 (bug hunt fixes), #243 (card art) and #244 (pinball) are open against `main`. The founder's spec (a 10 billion GamBits reserve vault, activity earning with pinball first, 100,000 GamBits = $10 of $MADx through the platform's swap, purchases at 3 a month and $500 credited at 50%, a full bug bounty tied to profiles, P2P as an extension of Market+ at the flat 1.88%, a 24 to 48 hour upgrade timelock with an emergency multisig, US-only so no Ontario review) is built on `claude/gambits-economy` (Workstream G$), stacked on #244. **Maths Engine Room provenance, from a search of past session transcripts (snippets only, not read in full):** the earliest hit is 2026-10-13 (a local-model session naming the Engine Room and IP Hot-Sheet files among the Presentation-Engine decks); PR #154 "Maths Engine Room" merged by 2026-11-09 (the TGE-comparables and Paseome 3D graph sessions refer to it, and its list left the 3D Paseome graph unbuilt); 2026-11-18, one file with twenty sections (#237); 2026-11-20, a handoff session quotes the page's "Twenty sections of maths. Pull the levers."; 2026-11-22, the request that "should contain all 20 sections of maths and associated concepts" (the Claude Docs artifact). **PR #241** (MADdegen, 2026-11-23, open) ports the missing legacy maths (`conviction-extensions.ts`, 28 tests) and adds Workstream L. **Not done this session:** card art CA3, the Engine Room and presentations and `madgambit.io` / `madgambit.fun` copy updates (they follow the merges), and the 3.0 sprint plan S1 to S19. **The QA Bug Hunter plugin still has not run**: a new session in `C:\mdc\mpp` was refused by the auto-mode classifier.

---

## PART II — CURRENT STATE

Everything below is believed true as of 2026-08-16. Where something is stale or contested it says so.

### 1. Stack

| Layer | Choice |
|---|---|
| App | Next.js 16, React 19.2.1, Tailwind v4 — in **`verify/`** (Vercel root directory) |
| Database | **Neon Postgres** via raw `pg` (node-postgres). No ORM. |
| Storage | Vercel Blob |
| Hosting | Vercel, GitHub-integrated, preview deploy per PR |
| Contracts | Solidity + Foundry in `contracts/`, Arbitrum One (42161) |
| Auth | Custom **SIWE** (`lib/siwe-verify.ts` + `verify/proxy.ts`) |
| AI | `@langchain/google-genai` + `langgraph`, **inside Next.js API routes** |
| Dev | Claude Code against GitHub PRs |

**The data layer is closed, not merely preferred.** ADR-008 makes `pg` Pool + Next.js Route
Handlers against Neon the **only** data pattern in this codebase: `lib/db.ts` is the single
client and `verify/app/api/**/route.ts` is the sole backend boundary. **No other database
platform, BaaS, or ORM is part of this orchestration** — any such dependency appearing in
`package.json` is by definition a regression, and needs an ADR superseding 008 before it is
anything else. That rule is positive and exhaustive, so it does not depend on maintaining a
list of named alternatives.

**Also explicitly rejected, do not reintroduce:** Drizzle · Prisma · NestJS · MongoDB · Privy ·
NextAuth · tRPC · a separate Python/FastAPI backend · "mEth" secondary currency.

Next 16 renamed `middleware.ts` → **`proxy.ts`**; confirmed on disk. The guest Basic-auth gate covers pages *and* `/api` (except `/api/health` and `/api/v1/health/db`).

### 2. Environment & secrets

Read by real code — set these:

| Var | Purpose |
|---|---|
| `GOOGLE_API_KEY` | Gemini — concierge, satire engine, embeddings. **Not** `GEMINI_API_KEY`. |
| `SESSION_SECRET` | HMAC for signed session cookies. Unset ⇒ SIWE verifies but issues no cookie ⇒ all wallet routes 401. |
| `CRON_SECRET` | Bearer for scheduled jobs. Routes 503 when unset. |
| `PAUSE_GUARDIAN_TOKEN` | `x-pause-guardian` header for emergency halt. |
| `SUBJECT_MAP_PEPPER` | HMAC pepper for identity index. Writes **throw** when unset. (`REGISTRAR_PEPPER` = legacy alias.) |
| `RELAYER_PRIVATE_KEY` | ERC-2771 meta-tx relayer hot wallet. |
| `GUEST_USER` / `GUEST_PASS` | Optional extra guest login. |
| `GDELT_QUERY` | Optional GDELT query override. |
| `NEXT_PUBLIC_*_ADDRESS` (4) | Optional; `lib/contracts.ts` has fallbacks on 42161. |

**Integration-injected — never hand-set:** `DATABASE_URL`, `BLOB_READ_WRITE_TOKEN`.
`lib/database-url.ts` also accepts `NEON_SKY_PARK_DATABASE_URL` and `NEO_DATABASE_URL`.

**Confirmed dead** (read by no code — do not re-add): `GEMINI_API_KEY`, `ALLOWED_WALLETS`, `NEXT_PUBLIC_SITE_URL`, `WIRE_LIVE`, the Upstash pair, `SENTRY_DSN`, `FEATURE_FLAG_GAMBIT_NODES`, `CORS_ALLOWED_ORIGINS`, `LUNAR_PHASE_OVERRIDE`, `NEXT_PUBLIC_VERCEL_ANALYTICS_ID`.

### 3. Deployment

Project **`mad-gambit-2.23`** (team `madgambit`, Pro), replacing the dead `mpp2.23`.

- Root Directory: `verify`
- Build: **`next build`** only. Migrations were removed from the build — they now run as a controlled, manual `npm run migrate:deploy` (with `npm run schema:verify` alongside). `SKIP_MIGRATIONS` is a legacy escape hatch; do **not** set it on Vercel, since normal builds no longer migrate.
- **`main` does not auto-deploy** — `vercel.json` sets `git.deploymentEnabled.main = false`; production deploys are manual/promoted.
- Neon connected via Vercel Marketplace ("connectable existing account"), branch-per-preview on
- Crons: `cron/rollup` 00:00 UTC · `perps/roll` 00:00 UTC · `registrar/lapse` 00:30 UTC — **daily only, because the Hobby plan rejects any more frequent schedule** (a sub-daily cron fails the whole production deploy). The 30-min `ingest/gdelt` schedule was dropped on 2026-10-26/27 for that reason; the route still exists and can be called with the `CRON_SECRET` bearer, and `proxy.ts` still bearer-passes it around the guest gate. Restore it on Pro. Runtime is Node 24.
- *Correction 2026-10-27:* the project now lives under team **`MAD-MPP`** (`team_ThJlmLcaIliE23YywpmA7uQf`, Hobby), project `prj_aiAAMWo4XvseAHHMMzIrH1ET1KCK`; production alias `mad-mpp-2-23-two.vercel.app`. The `madgambit` / Pro line above describes August.
- **Deployment Protection must stay OFF** — `proxy.ts` is the real gate
- Ignored Build Step allows `main`, `feat/*`, `claude/*` only
- GitHub secrets `DATABASE_URL` / `NEON_API_KEY` / `NEON_PROJECT_ID` are now unused and deletable
- Also injected by integrations: Upstash Redis (`REDIS_URL`, `KV_REST_API_URL`, `KV_REST_API_TOKEN`) — no Redis client exists in the app yet — and `BLOB_STORE_ID` alongside `BLOB_READ_WRITE_TOKEN`

### 4. CI

`.github/workflows/`: `ci.yml`, `unit-tests.yml`, `foundry.yml`, `placeholder-guard.yml`, `secret-scan.yml`, `dependency-review.yml`, plus `agentic-compile.yml` and the two gh-aw AI-review sources (`agentic-security-review.md`, `agentic-quality-review.md`). No Neon-branch workflow exists any more — that plumbing was retired.

| Gate | Status |
|---|---|
| Type-check (`tsc --noEmit`) | enforcing |
| Unit tests (vitest) | enforcing |
| Build (`next build`) | enforcing |
| Route-guard check | enforcing |
| Placeholder Guard | enforcing |
| Secret Scan (TruffleHog) | enforcing |
| Lint (eslint) | **report-only** — needs Next-16 realignment |
| Slither | **report-only** — 135 findings on `src/` awaiting triage |
| Dependency Review | **report-only** — needs Dependency Graph + GHAS |
| AI Security Review (gh-aw + Claude Code) | **advisory** — authz / business-logic / oracle-risk commentary; posts one PR comment, does not gate |
| AI Quality Review (gh-aw + Claude Code) | **advisory** — reuse / simplification commentary; does not gate |

Nothing blocks merge until branch protection actually requires these checks on `main`. The two AI review gates are deliberately non-blocking while they prove out; their `.lock.yml` files are generated by `gh aw compile` and only the `.md` sources are checked in so far.

**Coverage gap: `master-maths/` is gated by nothing.** No workflow's path filter matches it, so the
Kotlin client can stop compiling and every check still goes green. Workstream C5 (Part 0 §5).
Precedent: `contracts/script/**` sat outside `foundry.yml`'s filter the same way — `forge build`
compiled it, but the gate never ran on changes to it, leaving INTERLOCK L4 unverified until it was
found by accident.

**A third instance of the same pattern, fixed 2026-08-18: Placeholder Guard was scanning nothing.**
A git pathspec is not a shell glob. Without `:(glob)` magic, `*` already crosses `/`, while `**` is
*not* special and matches a literal path component — so `contracts/src/**/*.sol` demanded an
intervening directory that does not exist:

```
git ls-files 'contracts/src/**/*.sol'   -> 0   (should be 10)
git ls-files 'contracts/test/**/*.sol'  -> 0   (should be  9)
git ls-files 'verify/**/*.ts'           -> 203 (should be 206)
```

The pragma check had **never scanned a single contract**, and the code-token check silently skipped
the files at the top of `verify/` — including `proxy.ts`, the SIWE gate. The guard passed by
scanning nothing, which is worse than failing. Now `dir/*.ext`, with the trap written into the
workflow so it cannot be "tidied" back. All 19 contracts and 321 TS/TSX files pass, so this turned
coverage on without changing the verdict.

**The lesson, three times over:** a green gate is not evidence until you have confirmed it is
looking at something. Check the file *count* a filter or pathspec actually yields, not just its exit
code.

### 5. Database & migrations

**15** migrations, `verify/sql/0001–0015_*.sql`, applied by `verify/scripts/migrate.mjs` — one transaction each, tracked in a `_migrations` ledger, idempotent (`CREATE ... IF NOT EXISTS`). Schema lands **only** via reviewed numbered migrations; interactive `psql` is both discouraged and network-blocked in-container.

**The next free number is `0016`.** `0015_pack_open_counter.sql` shipped with the Phase-0 fairness fix, so the merge migration below is `0016_neon_merge.sql`, not `0015_*` — this section said "14 migrations" until 2026-08-18 and would have collided.

**Current blocker — three Neon databases, one app (2026-08-14).** Under the same Neon-via-Vercel integration there are three live Postgres databases:

| Role | Name |
|---|---|
| **Target** | `mad-mpp-2-23-postgres` (confirmed attached, Neon Free) |
| Source | `Neon-DB-MADMPP` — compare, then retire |
| Source | `neon-sky-park` — compare, then retire (the "sky park" project) |

`/api/v1/health/db` returning 503 with a ~10s connection timeout is the signature of a host that never answers — almost certainly this split rather than the earlier "quota suspension" or "wrong project" diagnoses, both of which are superseded.

**Founder-driven sequence, in order — do not skip ahead to the delete:**
1. Run the read-only inspection query (below) in each of the three Neon SQL Editors.
2. Diff the three outputs; decide a conflict policy per overlapping table.
3. Author the merge migration as `verify/sql/0016_neon_merge.sql`, following the existing migrations-as-code convention.
4. Validate row counts and app behaviour against the merged result.
5. **Only then** delete `Neon-DB-MADMPP` and `neon-sky-park`.

Blob (`mad-mpp-2-23-blob`) is explicitly out of scope.

**Why an agent session cannot do step 1:** egress to `*.neon.tech` and TCP 5432 is deliberately blocked in the agent container (verified: `console.neon.tech` and `api.neon.tech` both 403 through the proxy; 5432 unreachable). Either the founder runs the query and pastes results back, or a read-only Neon MCP server is connected to a future session (`.claude/skills/neon-db`) — which needs an interactive OAuth/API-key flow an agent can't perform for itself. **No agent should get write access for this task.**

```sql
-- A: every table in the public schema
select table_name from information_schema.tables
where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name;

-- B: column fingerprint per table
select table_name, ordinal_position, column_name, data_type, is_nullable, column_default
from information_schema.columns where table_schema = 'public'
order by table_name, ordinal_position;

-- C: primary keys — defines what "conflict" means per table
select tc.table_name, kcu.column_name
from information_schema.table_constraints tc
join information_schema.key_column_usage kcu
  on tc.constraint_name = kcu.constraint_name and tc.table_schema = kcu.table_schema
where tc.constraint_type = 'PRIMARY KEY' and tc.table_schema = 'public'
order by tc.table_name, kcu.ordinal_position;

-- D: approximate row counts (planner stats, not a full scan)
select relname as table_name, n_live_tup as approx_row_count
from pg_stat_user_tables order by n_live_tup desc;
```

### 6. Security

Nine layers (the first eight were `SECURITY_LAYERS.md`, folded in here):

1. **Edge headers** — `next.config.ts` `SECURITY_HEADERS` (+ `vercel.json`): `X-Frame-Options: DENY`, `nosniff`, `strict-origin-when-cross-origin`, Permissions-Policy, and a **CSP split into enforced (`frame-ancestors`/`base-uri`/`object-src`/`form-action`) and Report-Only** (`script-src`/`style-src`, reporting to `/api/v1/csp-report`). *Corrected 2026-10-27: this line said "No CSP yet"; it had shipped — see PART 0 §5.*
2. **SIWE wallet auth**
3. **Sessions/secrets** — `SESSION_SECRET`, guest pair, `CRON_SECRET`
4. **Rate limiting** — `lib/rate-limit.ts`; audit that every public route uses it
5. **Shield domain guards**
6. **Contracts** — Foundry + Slither; external audit vendor on file: **Hacken.io**, engage before mainnet
7. **Supply chain** — Secret Scan enforcing; Slither / Dependency Review / Lint report-only
8. **Governance/review** — skill lives in the separate `MADHATs-Claude-Enhancement` repo
9. **Anti-scrape and capture deterrents** (PR #169, 2026-10-27). *Server:* `lib/bot-guard.ts` in `proxy.ts` — scanner probe paths (`/.env`, `/.git`, `wp-login.php`, `*.php`, `*.bak` …) get a bodiless 404 before the gate; AI crawlers, search spiders, scanners (sqlmap, nuclei, nikto …), HTTP libraries and headless Chrome get a 403 **unless they carry a guest pass**; link-preview bots and `vercel-*` agents pass. `app/robots.ts` disallows everything and names the AI tokens; `X-Robots-Tag` + `metadata.robots` set noindex/noarchive/nosnippet/noimageindex; `Cross-Origin-Resource-Policy: same-origin` stops hot-linking; `display-capture=()` added to Permissions-Policy; `X-Powered-By` removed; browser source maps explicitly off. *Client:* `components/capture-guard.tsx` — a faint tiled watermark with the guest's name and date (from the script-readable `mg_viewer` cookie the proxy sets; not on `/beta`), a blur veil on the ⌘⇧ / Win+Shift screenshot chords and PrintScreen (which also overwrites the clipboard), print renders a notice, selection/copy/drag/context menu/save/view-source shortcuts off outside form fields, and an opaque veil when `navigator.webdriver` is true. Exempt: dev builds, `NEXT_PUBLIC_CAPTURE_GUARD=off`, and guests in `CAPTURE_ALLOWED_USERS` (`mg_cap=1`). **Limits, stated plainly:** no page can stop an OS screenshot, a phone camera, or a scraper that spoofs a browser UA and signs in; this raises the cost and makes leaks traceable. `/_next/static` is outside the proxy matcher, so JS bundles stay fetchable. Next step is Vercel Firewall bot rules.

**Do not restore** (placeholder stubs): `lib/auth/siwe.ts`, `app/api/session-keys/*`, `SessionKeyManager.tsx`, root `middleware.ts`. **Do not re-add** `ai-backend/.../auth.py` — deliberately migrated off; restoring it forks a second auth path.

**Genuine gaps to build fresh:** ERC-4337 session keys · CSP header.

Since the security map was written: SafeERC20 added and 3 open routes closed (#75); the `$MADx` transfer vulnerability is **fixed** (all 7 `madx` routes now use `lib/madx-route-auth.ts` — *do not re-fix it*, a stale-tree review reported it as open); **35 of 53 mutating routes still lack a wallet-session check** (privilege separation, not anonymous access — the guest gate covers them); `npm audit` was first run on 2026-10-27: **21 vulnerabilities (1 critical, 16 high) → 4 high.** `npm audit fix` cleared handlebars (critical), axios, undici, nanoid, js-yaml, follow-redirects, brace-expansion, fflate, source-map-js, vite and @vitest/mocker; the unused `@langchain/community` was removed (nothing imports it; it dragged in stagehand, deepmerge and openai@4), and `dotenv` is now an explicit devDependency because `scripts/init-vector-db.ts` imports it and had only ever resolved it transitively. **Remaining 4 high: zod 3.x** (GHSA-mrhx-c7xc-m3w5, memory exhaustion on oversized constrained collections) via `@langchain/core` and `@vercel/blob` → `@vercel/cli-config`; the fix is zod 4.6.6+, which needs those packages to accept it. The app validates no untrusted input with zod directly. Use **npm 11** (`npx npm@11`) for lockfile work: npm 10.9 crashes on this lockfile (`Cannot read properties of null (reading 'edgesOut')`), and CI runs Node 24 / npm 11.

### 7. Canonical numbers

**The numbers live in one place: `docs/maths/MAD_GAMBIT_MATHS_ENGINE.html`** (§1 constants, §13 rulings and open decisions), implemented and unit-tested in `verify/lib/gambit-game-math.ts`. This section no longer mirrors them: a second copy is how the five-version seed ask and the two supply figures happened. The code wins where the file and it disagree. Only the figures that are not maths stay here:

| Parameter | Value |
|---|---|
| Seed ask | $1M–$2M @ $12M pre · min viable raise $688K — ⚠️ **five versions now in circulation, see PART 0 §3 "One ask"**. Founder, 2026-11-17: a $1.48M seed, first close $250K–$300K released against pilot milestones, infrastructure tranche $25K–$35K ($50K ideal). |
| Deck composition | **992 = 112 base (8 factions × 14) + 784 crossovers + 56 chaos fusions + 32 legendary crossovers + 8 Golden Panderverse** (founder brief, 2026-10-27; `DECK_COMPOSITION`, pinned by `lib/pitch-canon.test.ts`) |
| Founder's Golden Ticket | **4,888** ERC-1155 — the VIP seat pool; minimum desired conversion **2,888** (founder, 2026-10-23; was 2,488); sold in the open-beta-launch campaign (founder, 2026-11-09). ⚠️ The investor decks still say 2,488 — Part 0 §5 |

**Fee distribution: settled 2026-11-19.** The rule is the two-stage waterfall in `splitFee`: the creator is paid off the gross on creator-made markets (28.8% → 40% by rung, or 60% on one of the 4,888 VIP seats), the community takes 28.8% of the platform's net and that is paid to the community treasury (founder ruling), the protocol keeps the rest. The older "35% Ops / 25% Shield / 10% Burn / 30% Community" split is superseded. `BondingCurve.sol` (`OPS_SHARE = 3500`) still carries it and must be changed to match (the maths file's §13, item 08). How the protocol's remainder divides between operations, the Shield pool and burn is not yet set.

**Never use again:** fee 1.66% / 2.88% / 4.88% · Shield 40% / 60% · "TeaBag" (old Shield name — banned in investor/public comms) · "MAD Upshot" · seed $2.4M–$3M · Y3 $42M · Base-L2-as-primary · $MAD 1B supply · 888-as-founders-NFT · creator fee 42% · phantom co-founders Isabella H. / Parphul B.

**Founder-stated traction (pitch notes, 2026-10-27; not verifiable from the repo):** 15,000 pre-launch sign-ups, no paid spend. Closed alpha December–February: 200 creators recruited through a creator agency, **196 completed**, **81%** chose the custom conviction build over a copy-script prediction-market MVP when forced to pick one. The founder frames it as **a preference result on a small sample, not retention**; no retention number exists yet, and the beta is designed to measure it. Use that framing verbatim; never improvise a retention figure. Kept out of public product copy (`content/madhatr/knowledge.md` house rules).

**Brand rules:** "MAD Gambit" = the platform, always. "MADHAT's Gambit" = card-game line + character, full name always. "MADHATs" alone = never.

> **Token distribution is contested.** the retired `CANONICAL_NUMBERS.md` (git history) (April) says 35% Public / 20% Liquidity / 15% DAO & Community / 10% Team / 10% Staking / 10% Reserve. The March "vFinal" whitepaper set says 45/15/15/15/10. April is later and this doc treats it as canonical — but the two have never been explicitly reconciled.

### 8. Contracts

`contracts/src/` — **10 contracts, 1,943 lines** (counted 2026-10-27; this said "11 files"): `MADMarketFactory`, `MADOptimisticOracle`, `MADDisputeVoting`, `MADShieldVault`, `MADStaking`, `MADCard1155`, `MADCard721`, `MADPortrait`, `MADPortraitKeyRegistry`, `FounderRegistry`.

⚠️ **On-chain creator share is a flat 40%** (`MADMarketFactory.CREATOR_FEE_SHARE_BPS = 4000`), not the 28.8% → 40% ladder that `splitFee` and canon use — see PART 0 §5. Market makers: parimutuel (`MADMarketFactory`, live) + MPP bonding curve for perp families. LS-LMSR proposed, not built. Oracle: `MADOptimisticOracle` + `MADDisputeVoting` (Phase A commit-reveal staked-$MADx voting, 5,000-$MADx threshold) — **merged, but merged ≠ deployed on-chain**.

Perp families live under `/api/v1/{faces,zeitgeist,epiphany,perps,registrar}`. Named-individual markets stay inert until the Phase-4 gate opens.

### 9. Open items & unresolved contradictions

**Founder-only decisions:**
- Promote `main` to production
- Neon quota — reset or upgrade plan, then remove `SKIP_MIGRATIONS`
- Attach `madgambit.io`
- npm registry egress allowlist (blocks dependency work in agent sessions — see Part V)
- GitHub Advanced Security toggles
- Push `v2.24-constellation` tag (git-proxy blocked in-session)
- Phase-4 named-subject gate: KMS choice, `MADPortraitKeyRegistry` deploy, 6 signed-off `registry_readiness` rows

**Unresolved contradictions — worth closing:**
1. **$MADx supply.** Canon says 888,888,888 fixed. The deployed Arbitrum One contract has a **mutable, mint-on-purchase** supply, cap 224,573,096, Pausable. Two candidate addresses appear across the archive (`0xb61ae772…fd18` Crystex fair-launch, and `0x6972370e…151f` used as the `lib/contracts.ts` fallback). **On-chain check performed 2026-10-23 and it eliminates the first address, it does not confirm it:** `0xb61ae772…fd18` on Arbitrum One (42161) is an unrelated ERC-20 — name "Serpentine Orkain", symbol **ORKx**, 18 decimals, total supply 60.073728, 2 holders, unverified source. `0x6972370e…151f` was not reachable that day; **the founder confirmed it as the real `$MADx` on 2026-10-26**, and a Blockscout read the same day shows a verified contract on Arbitrum One. Founder's stated source for the real total supply is the **Crystex campaign page, which is egress-blocked from the agent container** (Part 0 §4). **Supply answered 2026-11-09 (Part 0 §3):** total 888,888,888, with 270 million purchasable in the token sale (confirmed). Still open: the conflict with the 224,573,096 cap.
2. **Chain topology.** Current work targets Arbitrum One (42161) only, but the retired `CANONICAL_NUMBERS.md` (git history) restates Nova (gameplay) + One (vaults/$MADx) + HyperLiquid as founder-locked, and `contracts/foundry.toml` still configures an `arbitrum_nova` RPC. Either Nova is retired and the config is cruft, or it isn't.
3. **Token distribution split** — see §7.
4. **Card rarity taxonomy** — NFT docs use 7 tiers / 992 cards; later tokenomics docs use 6 tiers with different distributions. Relabel or genuine divergence, unknown.
5. **Auth history.** The entire business/pitch archive plans Privy + Alchemy AA-SDK; the app shipped custom SIWE. The pivot was never written down. Noted here so it stops resurfacing.

**Product backlog:** THE WIRE still demo-row · raw-hex design-token scrub (~82 values, 5 panels) not started · 4 dead components undecided · benchmark series undefined · slot-auction clearing still manual.

---

## PART III — FRONTEND QOL BENCHMARK (top 12)

Benchmarked 2026-08-16 against `verify/`. **SHIPPED** (done well) · **PARTIAL** (exists, gaps) · **ABSENT** (nothing in tree). Evidence is a real grep, not an estimate.

| # | Item | Status | Evidence |
|---|------|--------|----------|
| 1 | Variable-reward schedule on a non-linear ladder | **SHIPPED** | `gambit-game-math.ts` `VRS_TRIGGERS=[5,8,13,21,34]`, `streakReward` 1.3x→3.2x; `session-vrs.ts` persists streak, Fibonacci-ms durations (610/987/1597/2584/4181), Fibonacci particle counts (24/48/88/144/233) |
| 2 | Celebration / juice layer | **SHIPPED** | `joy-layer.tsx`, `vrs-toast.tsx`, `dopamine-glyphs.tsx`, shared `animate-vrs-burst` + `animate-gold-jackpot` keyframes |
| 3 | Reduced-motion accessibility | **SHIPPED** | 20+ call sites honor `prefers-reduced-motion`. Genuinely well done — usually the first thing teams skip |
| 4 | Haptics | **PARTIAL** | `navigator.vibrate` in `main-nav` (6ms), `bottom-nav` (8ms), `zliar-section` (12ms) only. Missing on pack open, VRS trigger, bet confirm, evolve |
| 5 | Audio | **PARTIAL** | Web Audio in `joy-layer.tsx` + `use-rip-sound.ts`. **No global mute/volume, no persistence** |
| 6 | Optimistic UI | **ABSENT** | **Zero** `useOptimistic`/`useTransition`/`startTransition`. Every mutation waits a full round-trip |
| 7 | Streaming / Suspense + skeletons | **ABSENT** | **Zero** `<Suspense>`, zero `loading.tsx`, zero skeletons. App Router streaming unused |
| 8 | Error boundaries | **ABSENT** | **Zero** `error.tsx`. Any server-component throw → default Next error page |
| 9 | Route-level code splitting | **ABSENT** | **Zero** `next/dynamic`/`React.lazy` across 93 components / 19,455 lines. `conviction-charts.tsx` is 1,965 lines + `recharts`; `three` + `@react-three/fiber` eagerly bundled |
| 10 | Font optimization | **ABSENT** | **Zero** `next/font`. Orbitron/Rajdhani not preloaded → FOUT + CLS on first paint |
| 11 | Image optimization | **PARTIAL** | 2 `next/image` importers vs 4 raw `<img>`; 25 card PNGs + brand assets unoptimized |
| 12 | View Transitions | **ABSENT** | **Zero** `startViewTransition`. Route changes are hard cuts — card→detail morph is the obvious unclaimed win |

**Read of the result.** The reward/celebration layer (1–3) is stronger than most production apps. The *engineering* QOL layer (6–12) is almost entirely unbuilt. **The app feels good once rendered, and slow getting there.** Every gap in 6–12 is standard React 19 / Next 16 surface the project already has dependencies for — no new libraries needed.

### Compliance boundary — read before actioning 1–5

Two standing constraints govern this area and were written deliberately:

- Master-plan suppress-list: *"'dopamine / VRS / novelty-seeking' neuroscience framing in any external doc"* — never reintroduce.
- `lib/joy-engineering.ts` header: *"This module adds NO new hidden mechanics and NO neuroscience framing… we keep the game-economy mechanic and drop the clinical 'dopamine / anticipation-circuit' language."*

The mechanics stay; the clinical framing stays out of anything user- or investor-facing. This document is internal and names them plainly — the moment any of it reaches a deck, whitepaper, or marketing surface, it must be reworded to game-economy language.

**One mechanic needs a decision, not silent expansion.** `dopamine-engine.tsx` implements a near-miss band (`const isNear = !won && roll < 0.58`) — a loss rendered as an almost-win. On free-play credits that is ordinary game feel. On a **real-money** market it is the single most regulated pattern in this space: near-miss recruits the same reward circuitry as a win while the user actually lost money, and it is precisely what gambling regulators and the dark-pattern literature target. **Recommendation:** confine near-miss to `madCredits`/demo surfaces, never render it against real `$MADx` stakes, and make that boundary explicit in code. Unchanged pending your call.

---

## PART IV — CHAINLINK VRF AUDIT

`vrf.chain.link` and `docs.chain.link` are both blocked by this environment's egress policy. This audit is built from the VRF v2.5 documentation surface via search plus a direct read of `contracts/`. Nothing was routed around the block; concrete on-chain constants (coordinator address, key hash) are marked **‹verify›** and must be read off live docs before implementation.

### What the subscription page is

`vrf.chain.link/<network>/new` is the VRF Subscription Manager: it creates a **subscription** — a funded account paying for randomness requests, holding balances in LINK and (v2.5) native gas token. You fund it, register **consumer** contracts against its numeric ID, call `requestRandomWords(...)`, and the coordinator calls back `fulfillRandomWords(requestId, randomWords)`. Sepolia is the rehearsal for the identical mainnet flow.

### The gap is real

No VRF anywhere in `contracts/src/` — 11 contracts, zero VRF imports. Randomness that *should* be provable is `Math.random()`:

| Call site | Decides | Exposure |
|---|---|---|
| `gambit-game-math.ts:615` — `const vrfResult = Math.random() * 100 + fibReward` | Card evolution | The variable is literally named `vrfResult`; the intent was always VRF |
| `api/v1/cards/evolve/route.ts:34` | — | Comment concedes: *"uses Math.random; the real roll is on-chain VRF, Phase-3 gated"* |
| `api/v1/cards/open-pack/route.ts` | Pack rarity, slot-0 guarantee | **`userNonce` read from the request body** — grindable |
| `api/v1/tournament/match/route.ts:50-65` | Match outcome, opponent power, rank | Server-side `Math.random()` |
| `gambit-game-math.ts:733-734, 970` | Shield premium band, scenarios | Server-side `Math.random()` |

### Value assessment — medium-high and above only

**HIGH — provable pack/card randomness.** Packs and evolution are the monetized RNG surface; "provably fair" is a marketable property, and the code already anticipates it. Requires the mint/evolve path to settle on-chain (`MADCard1155`/`MADCard721` exist) — VRF behind a route that writes only to Postgres proves nothing to a user.

**HIGH — VRF v2.5 native-token payment.** v2.5 subscriptions hold two balances (LINK and native), and premium moved from a flat fee to a percentage of callback gas. On Arbitrum One the whole flow can be funded in ETH — no LINK acquisition or treasury management.

**MEDIUM-HIGH — random juror selection in `MADDisputeVoting.sol`.** The most defensible non-obvious use: it removes "who resolves this market" as a manipulation surface on the optimistic oracle. Worth doing *before* tournament randomness.

**MEDIUM-HIGH — tournament seeding.** One VRF draw per round, per-match outcomes derived deterministically from that seed. Per-match requests are not economical.

**Explicitly not worth it:** VRF for market *resolution* (factual events — that's the oracle's job) · cosmetic randomness · anything settling only to Postgres.

### Cost & latency reality

Arbitrum callback cost is dominated by L1 calldata posting, and v2.5 prices premium as a percentage of callback gas — so cost per request is **variable and must be estimated on the target lane**, not assumed. Budget for subscription funding, a per-consumer callback gas limit, and 3+ block confirmations of latency. **Pack opening therefore cannot stay synchronous** — which is why the async-UX gaps below are prerequisites, not parallel work.

---

## PART V — TACTICAL IMPLEMENTATION PLAN

Sequenced by dependency. Governing constraint: **VRF makes pack-opening asynchronous**. Shipping it onto today's synchronous UI would replace an instant pack-open with an unexplained multi-second freeze — a downgrade. So QOL items 6/7/8 come first. Effort is engineer-days. Each phase is independently shippable and revertible.

### Phase 0 — Fairness bug (0.5 day, no dependencies)

Do this regardless of everything else; it is a live grindable-RNG hole.

1. `api/v1/cards/open-pack/route.ts` — stop trusting `body.userNonce`. Derive it server-side from `auth.owner` + a persisted per-wallet pack counter.
2. Same file — `madxBalance` is read from the request body (the route's own comment calls the check "decorative"). Either wire it to a real server-side balance source or delete it so it stops implying a guarantee it doesn't provide.
3. Add a regression test asserting two calls with an identical client-supplied nonce don't produce identical rarities.

**Exit:** pack outcomes are not caller-influenced. No UI change.

### Phase 1 — Perceived-performance foundations (2–3 days)

4. **Error boundaries** — `app/error.tsx` + `app/global-error.tsx`. On a money-handling product, the default Next error page reads as "site is broken."
5. **Streaming + skeletons** — `app/loading.tsx`, then per-route for `dashboard`, `markets`, `workbench`, `octavian`. Wrap slow data-dependent subtrees in `<Suspense>`; size skeletons to final layout so nothing shifts on hydrate.
6. **Font pipeline** — move Orbitron/Rajdhani to `next/font` in `app/layout.tsx`. These are brand-identity fonts currently causing FOUT on every cold load.
7. **Code splitting** — `next/dynamic` for `conviction-charts.tsx` (1,965 lines + `recharts`), `octavian-mesh.tsx` and anything pulling `three`, `perp-dials.tsx` (980 lines). `ssr: false` only where genuinely client-only (WebGL).
8. **Images** — convert the 4 raw `<img>`; route `public/cards/*` and `public/brand/*` through the optimizer with explicit dimensions.

**Exit:** measurably better LCP/CLS on the Speed Insights already wired in `app/layout.tsx`. **Take a before/after reading — this phase is worth nothing unmeasured.**

### Phase 2 — Interaction feel (2 days)

9. **Optimistic UI** — `useOptimistic` + `startTransition` on bet placement, `$MADx` transfer, card evolve, conviction tap. React reverts automatically on failure; pair each with a rejection toast reusing `vrs-toast.tsx` rather than adding a second toast system.
10. **Haptics coverage** — promote the 3-site `navigator.vibrate` pattern into one helper; fire on VRS node hit, pack rip, evolve result, bet confirm. Gate on `prefers-reduced-motion` for consistency.
11. **Audio** — add persisted global mute/volume, **defaulting to off**. Today `joy-layer` and `use-rip-sound` can make noise with no user control, the most common cause of a closed tab.
12. **Keyboard/focus** — only 3 `focus-visible` treatments against 92 `aria-` attributes. Add visible focus rings to the shared primitives in `components/ui/`.

**Exit:** every mutation echoes instantly; nothing makes sound without consent.

### Phase 3 — VRF on Sepolia (3–5 days)

Start only once Phases 1–2 provide a pending state worth showing.

13. **Read live config ‹verify›** — Arbitrum Sepolia VRF v2.5 coordinator address, key hash, min confirmations, max gas limit, from Chainlink docs. Do not hardcode from memory.
14. **Create + fund the subscription** for Sepolia; note the ID. Fund with testnet LINK *and* native to rehearse the v2.5 dual-balance model.
15. **Consumer contract** — new `contracts/src/MADRandomness.sol`: inherit `VRFConsumerBaseV2Plus`, import `VRFCoordinatorV2_5`, implement `fulfillRandomWords(uint256, uint256[] calldata)`, use `VRFV2PlusClient.RandomWordsRequest` with `extraArgs` setting `nativePayment` explicitly. Keep it a **generic seed provider** with per-consumer request accounting — do not fold pack logic in.
16. **Seed-parameterize the rarity math** — the key refactor. `openCardPack` / `attemptEvolution` become pure functions taking `seed: bigint`, so the identical function runs off a VRF word on-chain and a server seed in demo mode. `gambit-game-math.ts:615` becomes `seedToUnitInterval(seed) * 100 + fibReward`.
17. **Foundry tests** with a mock coordinator: request→fulfil happy path, fulfil-twice rejection, callback-gas exhaustion, and the slot-0 ≥Uncommon guarantee holding across a large sampled seed space. `foundry.yml` + Slither gate these automatically.
18. **Async pack UX** — request (optimistic "sealed pack shaking") → pending → reveal on callback. The existing `use-rip-sound` + `pack-opening.tsx` choreography suits covering the wait; the anticipation gap is a feature *provided it's shown*, not a frozen button.

**Exit:** provably-fair pack open demonstrable end-to-end on Sepolia.

### Phase 4 — Mainnet + the higher-value oracle use

19. Re-run step 13 against **Arbitrum One**; budget subscription funding against real callback-gas premium — estimate on the actual lane, don't extrapolate from Sepolia.
20. **Random juror selection** in `MADDisputeVoting.sol` — do this before tournament randomness.
21. **Tournament seeding** — one draw per round, matches derived deterministically.

---

## WORKSTREAM B — Exterior Workbench Experience

Independent of Phases 0–4 above; touches the desktop-only space *outside* the phone frame. Numbered separately to avoid colliding with the VRF/QOL phase numbers.

### B-Phase 1 — Octavian mesh: size, shared state, firefly anomalies (1.5–2 days)

> **Re-scoped 2026-08-16 against current `main`.** `octavian-mesh.tsx` **no longer exists**: commit `bb99269` merged both visuals into one engine, `components/octavian-creature.tsx`, with `variant="compact"` (workbench corner HUD) and `variant="full"` (`/octavian` + inline on `/preview`). Two of the three things originally scoped here already shipped — see below — so this phase is smaller than first written.

**Already shipped, do not rebuild:** wheel + pinch zoom (`ZOOM_MIN = 1/6`, `ZOOM_MAX = 4`), two-axis drag-to-orbit, click-to-select, double-click pop-out overlay, and the three-tier creature-mood system. The container is already a "3D box" (layered shadow/inset, glass sheen, gold backing) at 3× the old 256px base, clamped 280–768px.

**B1.1 — Resize to the perps-deck container idiom.**
The perps deck container (`perp-dials.tsx:714`) is the size/shape reference: `borderRadius: 24`, `padding: clamp(10px, 1.4vw, 16px)`, gradient `--pn`→`--bg` background, 1px `--tx`-mix border, dual box-shadow (gold rim + cyan bloom); its instruments size off `maxWidth: calc(252px * var(--dial, 1))` with `aspectRatio: 280/168`. Replace the creature's current 280–768px clamp with that container and a `--dial`-equivalent scale variable. Lift the container into a shared primitive in `lib/instrument-chrome.ts` rather than copy-pasting the literals a third time — that module already exists for exactly this (it absorbed `fibonacciSphere`/`resolveColor`/`P3` in PR #80). Note the creature deliberately **never resizes its box on zoom** — only the rendered mesh scales (`R = min(w,h) * 0.42 * zoom * (1 - 0.05 * tierBlend)`); preserve that separation.

**B1.2 — Share state across mounts.** The remaining real gap. Zoom, orbit and mood all live in refs *inside* `OctavianCanvasPanel`, so every mount is independent — the header comment states plainly that "the popped-out instance is a separate mount with its own mood/orbit." Compact, full, and popped-out therefore drift apart. Hoist that state (`zoomRef`, orbit yaw/pitch, mood tier + decay clock) into one shared store — a module-level store with `useSyncExternalStore`, or context — so all mounts read and write the same values and prodding the corner orb is visible on `/octavian`. Keep `NODE_IDS`/`EDGE_STEPS`/`fibonacciSphere` as the single source of node placement; do not fork the geometry.

*Note on the phone zoom:* the HUD is a deliberate **sibling** of `.mg-device` so `--mg-device-zoom` does not scale it (documented in its header, following the `.mg-zoombar` convention). If you also want it to track phone zoom, consume `--mg-device-zoom` in the creature's own container **while staying a sibling** — moving it inside the zoomed subtree inherits phone clipping and breaks its fixed-position/safe-area layout.

**B1.3 — Spheres → firefly star anomalies.**
Today each node renders as a uniform circle at a fixed `fibonacciSphere` point. Wanted: varied, bright, natural star-like bodies that drift and dart like fireflies. Implementation shape:
- **Per-node identity** — derive a stable seed per `NodeId` (hash the id, don't `Math.random()` — it must survive re-render and match server paint). From it derive size, hue offset within the active skin's accents (`resolveColor` against `--ac`/`--a2`/`--gd`), corona spread, and base brightness. Variety comes from the seed, not from randomness at draw time.
- **Star rendering** — replace the flat circle with a layered radial-gradient core + 4/6-point diffraction spikes + soft bloom, sized off the seed. Cheap in 2D canvas: one `createRadialGradient` per node plus two crossed gradient strokes for spikes.
- **Firefly motion** — offset each node from its Fibonacci anchor by a small wander vector: two summed sine terms at incommensurate frequencies (per-node phase from the seed) gives organic drift without a physics step. Layer an occasional "dart": a low-probability per-node impulse eased over ~400–700ms toward a nearby point, then relax back to the anchor. Anchors stay authoritative so the mesh never structurally deforms and edges keep meaning.
- **Bioluminescent pulse** — brightness on its own slow sine, *desynchronised* per node (again seed-phased). Fireflies read as alive because they're out of phase; synchronised blinking reads as a loading spinner.
- **Reduced motion** — `prefers-reduced-motion` must pin every node to its anchor at constant brightness. Non-negotiable: the codebase honours this at 20+ sites and this is the most motion-heavy thing in it.
- **Perf budget** — 20 nodes × (gradient + spikes + bloom) per frame on the existing `runInstrumentLoop`. Profile it; if it costs, pre-render each distinct star to a small offscreen canvas once and blit per frame.

**Exit:** exterior orb matches perps-deck container sizing, tracks phone zoom, and reads as a living constellation rather than a dot-graph — with motion fully suppressed under reduced-motion.

### B-Phase 2 — O-V deck → interactive exterior experience (4–6 days)

**Source — use the repo, not the HTML.** The latest O-V deck is the private repo **`MADdegen/OV-Deck-2026`** (Vite + React, last commit 2026-07-31 `079fce0`), *not* `verify/public/pitch/ov-pitch-deck.html` — that HTML is an older Angular-generated export. The repo gives structured slide data in `src/slidesData.ts` (212 lines: `id`, `title`, `subtitle`, bullet arrays) so no HTML parsing is needed at all, and it already ships eight interactive components worth mining rather than reinventing: `CardDeckViewer`, `TokenomicsVisualizer`, `TripleThreatOracleVisualizer`, `DutchAuctionBooster`, `InteractiveSimulator`, `DataRoomDashboard`, `InteractiveCodePlayground`, `PresenterControls`.

**B2.1 — Its 12 slides (from `slidesData.ts`):**
0. MΛĐ Gambit L.C. (hero) · 1. MΛĐĐΞX ($MΛĐx) Launch · 2. Production & Speculation · 3. MAD Upshot: The Card Economy · 4. MAD Shield Protection · 5. Triple-Threat Oracle Cascade · 6. $MADx Tokenomics · 7. Defensible IP & Cap Table · 8. The Golden Stack: $0 Infrastructure · 9. Vanguard Synergy & Co-Building · 10. The Ask: Alignment and Runway · 11. Claim Your Co-Development Pass

**B2.1a — Three canon conflicts found in the deck. Resolve before any of it reaches a user surface:**
- **Wyoming vs New Mexico.** Slides 0 and 7 say "Wyoming L.C." twice. The formation record in this repo's archive says **MAD Gambit LLC was filed in New Mexico on 2026-03-25**. One of the two is wrong; this is a legal-entity fact on an investor slide, so it needs a definitive answer, not a merge.
- **"MAD Upshot"** (slide 3) is banned by the canonical brand rules (Part II.7) — and the deck is *newer* than the ban, so it was reintroduced rather than simply left stale.
- **Creator Ladder — RESOLVED, the deck is correct.** The deck's tiered creator fee "28.8–60% by status (User / MinorCreator / CR8TR)" is canon: `verify/lib/node-registry.ts` records a founder sign-off dated **31 Jul 2026** adopting the ladder over the flat 40%, and it is implemented as `CREATOR_LADDER` in `gambit-game-math.ts`. Part II.7 has been corrected — the master doc was stale here, not the deck. Two conflicts remain (Wyoming/New Mexico, "MAD Upshot").

**B2.2 — Two blockers to resolve before building.** Both are content problems, not engineering ones:
- **Slides 8, 10, 11, 12 are investor-facing** (cap table, co-building, the ask, co-dev pass). The exterior workbench is a *user* surface. Surfacing fundraising material there leaks it to every visitor. **Recommendation: map only slides 2–7 and 9** to the exterior; keep 1 as ambient branding; gate 8/10/11/12 behind an explicit investor route or drop them.
- **Slide 4 says "MAD Upshot"** — a name the retired `CANONICAL_NUMBERS.md` (git history) marks **deprecated, do not use**. The deck predates that rule. Retitle to the card-economy language before it reaches a user surface, or the app will contradict its own canon.

**B2.3 — Bind sections to registry nodes, don't invent state.**
`lib/node-registry.ts` (20 nodes) is already the state source the HUD reads, and several deck sections map straight onto existing node IDs — `tokenomics`, `fee-waterfall`, `staking`, `madconv`, `markets-all` are already used by `LEGEND_IDS`. Map each retained deck section to its corresponding node; where a section has no node, add one to the registry rather than special-casing the component. The registry is a synchronous import, so this stays fetch-free like the current HUD.

**B2.4 — Interaction model.**
Position section panels around the phone exterior on the same convention as `.mg-zoombar` and the existing HUD: `position: fixed`, safe-area insets, `z-index: 50`, glass panel, self-gated on `isDesktop` (`DESKTOP_MIN = 1024`) — there is no exterior space below that width, and the whole feature must no-op on mobile. Selecting a firefly node in B-Phase 1's mesh focuses its corresponding section; selecting a section highlights its node. That reciprocal link is what makes it a *secondary experience* rather than a sidebar — one shared selection state, two representations.

**B2.5 — Content extraction.**
Port `slidesData.ts`'s retained slides into a typed module (`lib/ov-deck-content.ts`) at author time — headline, 2–4 bullets, bound node ID, accent. Do **not** fetch from the deck repo at runtime and do **not** parse the old HTML export. Reconcile every number against Part II.7 canon first (see B2.1a); where deck and canon disagree and the conflict is unresolved, omit the figure rather than shipping a contradiction.

**B2.6 — Reuse, don't duplicate.** `components/ov-deck-selector.tsx` already exists (3 named deck versions driving live conviction math via `OV_DECKS`/`calculateDeltaLimit`). Check whether the new selector should extend it rather than adding a second deck concept with the same name.

**Exit:** a desktop-only exterior experience where the Octavian constellation and the deck sections are two views of one selection state, carrying only user-appropriate content at canonical numbers.

### Explicitly not doing

VRF for market resolution · VRF for cosmetic randomness · VRF behind Postgres-only routes · expanding near-miss onto real-money surfaces (founder decision, see Part III) · surfacing investor-only deck slides on a user surface (B2.2).

---

## PART VI — MASTER MATHS & ALGORITHMS (moved 2026-11-18)

The maths has one home: **`docs/maths/MAD_GAMBIT_MATHS_ENGINE.html`**, the Engine Room, twenty sections: §1 to §13 the engine as built, §14 to §20 the new maths. Its Reference page holds the equations as written; its §13 holds the open rulings. It replaces the former Part VI (master maths and algorithms) and Part VII (tokenomics formulas), the Engine Room copies in the presentation and site repos, and the older reference documents. **The code is still the authority** (`verify/lib/gambit-game-math.ts` and its neighbours): where the file and the code disagree, the code wins and the file is wrong. **Do not create a second maths document.** Planning about the maths (which items are built, sign-offs waiting, sprint order) stays here, in Workstream S.

| Old location | Now |
|---|---|
| Part VI §1 constants, §2 to §12, §12b | Engine Room §1 to §12b |
| Part VI §2b, the Paseome | Engine Room §2b |
| Part VI §13, contradictions | Engine Room §13 (rewritten 2026-11-18; it corrects a wrong contract address, a retired Year-3 figure and the "five market types" line in the old text) |
| Part VII, sell pressure, burn cap, evolution burn, staking, revenue allocation | Engine Room, Reference page ("Tokenomics formulas, legacy narrative") |
| The new maths (M1 to M7, Boardy's eight foundations) | Engine Room §14 to §20 |
| Numeric source of truth | Part II.7 (unchanged) and Engine Room §1 |

The eight libraries behind §14 to §20 are in `verify/lib`: `path-independent-cost`, `conviction-scaling`, `volatility-bound`, `shield-book`, `inventory-bound`, `spread-machinery`, `market-diagnostics`, `no-trade-reasons`. Library only: nothing is wired, and no canonical constant was changed. The Engine Room's state labels say what is built. The M-item state table in Workstream S is the planning record.

---

## PART VII — THE ENGINE ROOM: TOKENOMICS FORMULAS (moved 2026-11-18)

Moved into the maths file with Part VI (see above): the Reference page, "Tokenomics formulas, legacy narrative". Where it disagreed with the code or the canon (68% maximum APY, the 35 / 25 / 10 / 30 platform allocation against the 28.8% community share of net) the file says so.

---

## PART VIII — HOSTING PLATFORM EVALUATION (2026-08-18)

> ## ✅ DECIDED — staying on Vercel + Neon (2026-08-18)
>
> **Read this before reading the rest.** This part is a **contingency plan, not a proposal.**
>
> **What the audit actually found was optionality, not a verdict.** It was commissioned as "find an
> up-and-coming Vercel alternative"; it answered that, and Sevalla is the ranked pick if the day
> comes. What it did **not** find is a reason to go — no cost wall, no scaling limit, no capability
> gap. The live problems are the CI outage (Part 0 §1), the three-database Neon split (Part II.5)
> and the report-only gates. **None of those are Vercel's doing, and none of them improve on another
> host.** Do not mistake "the exit is cheap" for "the exit is indicated."
>
> **A timing point that would hold even if the merits were closer:** hosting cannot be migrated
> while GitHub Actions is refusing to run jobs. That move is precisely the change that needs
> type-check, build, tests and secret scan watching it, and right now none of them execute.
>
> **What would reopen this**, in rough order of likelihood:
> 1. A Vercel bill that outgrows the platform's value — the only argument with real force, and it
>    needs your actual invoice, which no agent can see.
> 2. Sustained connection-pool pressure under `pg` (ADR-008) that a persistent container would fix.
> 3. Needing long-running workers or queues — genuinely awkward on Vercel, native on the §3 field.
> 4. A Vercel platform incident of the severity Railway's 2026 record shows (§5).
>
> Absent one of those, **the cheapest correct action is to do nothing**, and the §1 coupling table
> is the reason that stays true: the exit does not get more expensive by waiting.

*Everything below is the audit as run, kept for whenever one of those triggers fires. The §7
‹verify› list still applies — those figures were never confirmed against live pages.*

### 1 · The finding that decides this: the app is barely coupled to Vercel

Measured against the tree, not assumed. **Every** Vercel-specific surface in `verify/`:

| Surface | Extent | Portable? |
|---|---|---|
| `next.config.ts` | already `output: "standalone"`, and its own header comment says *"works directly in AI Studio and Google Cloud Run… run with `node .next/standalone/server.js`"* | **already portable — this was built to run in a container** |
| `@vercel/*` imports | **two, in the whole app**: `lib/vercel-blob-store.ts` and one `@vercel/speed-insights` line in `app/layout.tsx` | yes |
| `lib/vercel-blob-store.ts` | 44 lines, **one** consumer (`app/api/v1/registrar/lapse/route.ts`), and it already implements a pre-existing `ObjectStore` interface from `lib/portrait-vault` | yes — an S3 swap is a *second implementation of an interface that already exists*, not a refactor |
| `process.env.VERCEL*` | **zero references** in application code | n/a |
| `export const runtime` | **zero** — nothing is pinned to the Edge runtime, so `proxy.ts` is a plain Node proxy | yes |
| ISR | no page-level ISR at all; two route handlers carry `revalidate = 300` (`feeds`, `news/satirical`) | yes, with a caveat — §4 |
| `vercel.json` headers | **redundant**: `next.config.ts`'s `SECURITY_HEADERS` is a strict superset (adds CSP, Referrer-Policy, Permissions-Policy) | yes — headers travel with the framework, not the platform |
| `vercel.json` `crons` | 3 daily jobs — `cron/rollup` 00:00, `perps/roll` 00:00, `registrar/lapse` 00:30 (the 30-min `ingest/gdelt` schedule dropped 2026-10-27: Hobby allows daily only) | **the one real port**: needs a platform scheduler |
| `vercel.json` `git` / `ignoreCommand` | Vercel-only branch rules | replaced by the new platform's equivalent |
| Database | **Neon, an independent managed Postgres reached over `DATABASE_URL`** — not Vercel Postgres | **does not move at all** |

**The shape of this app argues for a container, not for serverless.** 90 route handlers, a custom
SIWE proxy, three crons, and ADR-008's `pg` **Pool** — a long-lived pool is actively penalised by
per-request serverless isolates and is exactly right on a persistent Node process. The one thing
Vercel does that a container does not is per-route autoscaling and CDN-backed ISR, and this app
uses neither.

**Conclusion: the lock-in is one 44-line file, one analytics import, and three cron entries.**
That is the whole cost, and it is low enough that platform choice should be decided on merit
rather than on switching cost.

### 2 · Why the question is answerable at all in 2026

**Next.js 16.2 (March 2026) shipped a stable, public Adapter API**, built with OpenNext, Netlify,
Cloudflare, AWS Amplify and Google Cloud. Platforms no longer reverse-engineer `.next/`; the build
emits a typed, versioned description of routes, prerenders, assets, runtime targets and caching
rules. This is what unblocked full Next 16 support — `proxy.ts` included — off Vercel.

Status as of writing: **verified adapters for Vercel and Bun**; Netlify, Cloudflare and AWS
(via OpenNext) in active development. Every PaaS below therefore still runs Next.js the *other*
way — as a standalone Node server in a container. For this app that is fine (§1), and it means
adapter maturity is **not** a gating concern for us the way it would be for an ISR-heavy site.

### 3 · Candidates

Ranked against what this repo actually needs: Node container · managed Postgres · S3-compatible
private object storage · scheduled jobs · per-PR preview environments.

| Platform | Own Postgres | Object storage | Cron | PR previews | Read |
|---|---|---|---|---|---|
| **Sevalla** (Kinsta) | ✅ managed, from ~$5/mo | ✅ S3-compatible, R2-backed, $0.02/GB, **zero egress** | ✅ cron process type | ✅ | **Recommended.** Genuinely up-and-coming — took over Kinsta's whole PaaS line on 2026-02-02 — but with an established parent rather than a runway clock. Only platform here that covers all four needs *and* the object-storage half. |
| **Northflank** | ✅ from ~$3.91/mo | via BYOC / S3 | ✅ | ✅ built-in | The serious-infrastructure pick: BYOC, multi-cloud, managed K8s, GPUs, per-second billing, $50/mo free credits. More power and more configuration than this app needs today; the right answer if the platform later grows workers and queues. |
| **Zerops** | ✅ managed, HA option | ✅ S3-compatible | ✅ | ✅ | The most "up-and-coming" of the set — private networking, hostname service discovery, credentials auto-injected, queues and search in-catalogue, 2026 work on workload-aware Postgres tuning. EU-based. Smallest company: the highest-variance pick. |
| **Render** | ✅ compute ~$6/mo + $0.30/GB storage | ❌ | ✅ | ✅ | Boring and safe, and *not* up-and-coming. Note: **no native ISR** on a standalone server — irrelevant here (§1). |
| **Railway** | ✅ auto-injected `DATABASE_URL`, one-click HA Postgres (Patroni, Mar 2026) | ❌ | ✅ | ✅ | Best DX and the tightest DB integration — **but see §5.** |
| **Coolify / Dokploy** | self-managed | self-managed | ✅ | ✅ | Self-hosted on your own VPS. Cheapest at scale, and you become the SRE. Wrong trade for a one-founder team already short on operator time. |
| **Cloudflare Workers** | ❌ (Hyperdrive proxies to an external PG) | ✅ R2 | ✅ | ✅ | Best edge story, and an OpenNext adapter in development — but no first-party Postgres, which is precisely the bonus asked for. |

### 4 · Recommendation

**Sevalla**, with **Neon staying exactly where it is** — at least through the first cutover.

Two decisions, and they should be taken separately:

1. **Move the runtime.** Sevalla runs the standalone build the config already produces, gives the
   `pg` Pool a persistent process to live in, and covers Blob and the three crons with first-party
   services instead of one-off glue.
2. **Leave the database.** Neon is not a Vercel product and nothing forces it to move. Changing
   host *and* database in one step means a failure has two candidate causes. Move the runtime,
   confirm it, and only then decide whether consolidating onto Sevalla Postgres is worth it.

There is a real argument for consolidating later: it would collapse the **three-database Neon
split** (Part II.5) into one migration onto one clean target, and put the database on the same
private network as the app. That is a genuinely attractive endgame — but it is the *second* move,
not the first, and it is gated on the same founder-run inspection that Part II.5 already blocks on.

**The `revalidate = 300` caveat, stated plainly:** on a standalone server that cache is
per-instance. At one instance, nothing changes. Past one instance, `feeds` and
`news/satirical` refetch per pod — which costs upstream calls, not correctness. If it ever matters,
the fix is a shared cache handler, which is the same fix everyone self-hosting Next uses.

### 5 · The case against Railway, since it is the obvious pick

Railway has the best integrated-database experience of the set and would otherwise top this list.
Against it: it published incident reports for **2026-02-11** and for **2026-05-19**, the latter a
~8-hour platform-wide outage after **Google Cloud suspended Railway's own production account** —
API, control plane, databases and compute all down, persistent disks inaccessible. Contractual
SLAs exist only on Business Class and above; Hobby and Pro publish targets without them.

Some of the harshest commentary comes from competitors (Northflank, Kuberns) and should be
discounted accordingly — but the two incident reports are Railway's own. For an app that will
custody real `$MADx` and settle markets on a lunar clock, a single-cloud-account dependency with
no SLA at our tier is the wrong risk, and it is the one factor that outweighs Railway's better DX.

### 6 · Migration checklist, if the decision is yes

Small enough to state completely:

1. `lib/s3-object-store.ts` — second implementation of the existing `ObjectStore` interface. Keep
   `deletable: true`; crypto-shredding depends on it, and a store that cannot really delete breaks
   THE LAPSE. Select on env, keep `vercel-blob-store.ts` until the cutover is proven.
2. Drop `@vercel/speed-insights` from `app/layout.tsx` (and its `connect-src` entry in the CSP).
3. Port the three crons to the platform scheduler. **They stay HTTP calls to the existing routes**,
   still bearing `CRON_SECRET` — the handlers already export `GET` and `proxy.ts` already
   bearer-passes them around the guest gate. Nothing in the app changes.
4. Reproduce the env set (Part II.2). `DATABASE_URL` stops being integration-injected and becomes
   an ordinary secret — **note this**, since Part II.2 currently says never to hand-set it.
5. Point a preview environment at a Neon branch; keep `main` non-auto-deploying to match
   `vercel.json`'s current posture.
6. Cut DNS last, and keep the Vercel project alive until the new one has survived a full lunar leg
   boundary — a roll is the one event no staging environment reproduces.

**Do not** promote CSP `script-src`/`style-src` to enforced during the same change (Part 0 §5).
A white-screen during a host migration is indistinguishable from a failed migration.

### 7 · Facts marked ‹verify›

`sevalla.com` and `docs.sevalla.com` are **egress-blocked from the agent container** (Part 0 §6),
so Sevalla specifics came from search summaries and third-party writeups, not the live pages.
Confirm before committing:

- **Pod pricing** ‹verify›: S1 0.5 CPU/1 GB **$10/mo**, S2 1 CPU/2 GB **$40/mo**, M1 0.5 CPU/2 GB
  **$20/mo**. The S1→S2 jump is 4× price for 2× resources, which is odd enough to be a
  transcription artefact. A Next.js standalone server wants ≥1 GB, so the realistic line is M1 or
  S2 — **the difference between them is the whole cost story**, and it is the one number worth
  checking first.
- **Cron process type** ‹verify›: reportedly a process that launches on schedule and exits, with no
  persistent storage and no horizontal scaling. Fine for three HTTP pokes; confirm the schedule
  syntax and any minimum interval.
- **Preview environments** ‹verify›: PR previews are opt-in and bill build minutes and bandwidth.
  One source describes previews being created *on merge*, which would be the wrong semantics for
  this repo — confirm previews are per **open PR**, since every gate here runs against a preview.
- **Object storage** ‹verify›: S3-compatible, Cloudflare R2-backed, $0.02/GB, zero ingress/egress,
  six regions. Confirm **private-by-default** buckets — `vercel-blob-store.ts` deliberately
  requires a private store because portrait ciphertext must never be served from a public URL.

---

## APPENDIX A — PITCH DECK VERSION LINEAGE

| Version | File | Date | Slides | Seed Ask | Fee | Shield | Y3 Revenue | Key Changes |
|---------|------|------|--------|----------|-----|--------|------------|-------------|
| v1.5 (OLDER) | MAD_Gambit_PitchDeck_v1.5_OLDER.pdf | ~Feb 2026 | 15 | $2.4M-$3M | 1.66% | 40% | $16.5M-$42M | Original deck, older financial model |
| v1.2 (CURRENT) | MAD_Gambit_PitchDeck_v1.2_18slides.pdf | Mar 2026 | 18 | $1M-$2M | 1.88% | 28.8% | $154.5M | Updated financials, 45/15/15/15/10 distribution |
| Hi-Fi PAD2 | MADGambit_HiFi_PAD2_PitchDeck.pdf | Mar 2026 | 18 | $1M-$2M | 1.88% | 28.8% | $154.5M | Orbitron/Rajdhani fonts, gold foil |

### Data Evolution Between Versions

#### v1.5 → v1.2 Changes (CRITICAL)
- **Seed Ask:** $2.4M-$3M → **$1M-$2M** (reduced)
- **Platform Fee:** 1.66% → **1.88%** (increased)
- **MAD Shield:** 40% → **28.8%** (corrected for actuarial solvency)
- **Y3 Revenue:** $42M → **$154.5M** (updated model with more aggressive DAU growth)
- **Distribution:** 40/20/15/15/10 → **45/15/15/15/10** (more to community)
- **TAM:** $192.1B (unchanged)
- **Team slide:** Added photos and advisor details
- **Token supply:** 888,888,888 (unchanged)
- **Competitors:** Added Pump.Fun, Limitless, PredictIt to comparison matrix

#### v1.5 Still Contains (NOT in v1.2)
- "Base Stake Yield: 40%, VIP: 60%" (v1.2 uses tiered 8-68%)
- "Yield Bond Insurance" language (v1.2 uses "MAD Shield")
- "$37B+ monthly volume expected" market timing data
- Circular economy butterfly model infographic (v1.2 references but different layout)
