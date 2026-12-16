#!/usr/bin/env python3
"""Regenerate the two custom-perpetual product sheets (.docx + .md twins).

    python3 scripts/build-perp-sheets.py docs/

Emits, into the given output directory:
    FIVE_FACES_Product_Sheet_Technical_Spec.docx  + .md
    ZEITGEIST_Product_Sheet_Technical_Spec.docx   + .md

Edit the SHEETS blocks below, re-run, and both formats stay in sync.

Stdlib only. python-docx is not installable in this environment, so each .docx
is assembled by cloning an existing house-format package
(docs/MAD_FORGE_Product_Sheet_Technical_Spec.docx) and rewriting word/document.xml,
word/header1.xml and docProps/core.xml. Styles, fonts and numbering are inherited,
so the output matches the Gossip-Cop / Perpetual Epiphanies sheets exactly.

Block grammar:
    ("brand", text)          MΛDHAT'S GAMBIT lockup
    ("title", text)          big purple product name
    ("sub",   text)          italic subtitle
    ("meta",  text)          grey meta line
    ("h1",    text)          Heading1
    ("h2",    text)          Heading2
    ("p",     text)          body paragraph
    ("li",    text)          bullet
    ("table", [[cells...]])  first row is the header row
"""

import os
import re
import sys
import zipfile
from xml.sax.saxutils import escape

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
TEMPLATE = os.path.join(REPO, "docs", "MAD_FORGE_Product_Sheet_Technical_Spec.docx")
FONT = '<w:rFonts w:ascii="Arial" w:cs="Arial" w:eastAsia="Arial" w:hAnsi="Arial"/>'

# ── shared blocks ────────────────────────────────────────────────────────────

CANONICAL_CONSTANTS = ("table", [
    ["Constant", "Value", "Code home"],
    ["Platform fee", "1.88% (FEE_BPS 188)", "PLATFORM.FEE_BPS"],
    ["Creator profit share", "28.8% everyone · 40% at 25K+ followers · 60% VIP seat or Triple 8 Golden Ticket", "creatorShareBps"],
    ["Community share", "28.8% (COMMUNITY_SHARE_BPS 2880)", "PLATFORM.COMMUNITY_SHARE_BPS"],
    ["Shield recovery", "28.8% std · 40% ceiling · 60% VIP", "SHIELD_RECOVERY_PCT / _PREMIUM_PCT / _WHALE_PCT"],
    ["Shield premium band", "2%–4% of stake · safety margin 0.35", "SHIELD_PREMIUM_MIN/MAX · SHIELD_SAFETY_MARGIN"],
    ["Perp trigger gate", "0.60", "PLATFORM.PERP_TRIGGER_THRESHOLD"],
    ["Vote power cap", "min(√stake, 240)", "PLATFORM.VOTE_POWER_CAP · votingPower"],
    ["GARCH(1,1)", "ω 0.0001 · α 0.05 · β 0.90 · σ∈[0.09,0.68]", "garchUpdate · garchAmplification"],
    ["Synodic month", "29.530588853 d", "LUNAR_CYCLE_MS"],
    ["Conviction epoch", "1979-12-08", "IMMACULATE_CONCEPTION_EPOCH_MS"],
    ["$MADx supply / burn cap", "888,888,888 fixed · ≤4.9% per 30d", "MADX_FIXED_SUPPLY · FURNACE_BURN_CAP"],
])

MASK_CODEX = ("table", [
    ["Face", "Codex definition (canon, verbatim)"],
    ["THE SAINT", "Performed virtue. Claims the moral high ground and invites the halo — sincerity neither assumed nor denied."],
    ["WHITE RICE", "Flavourless by strategy. Offends no one, commits to nothing, survives everything."],
    ["THE MEGALOMANIAC", "Empire over everything. Scale, dominion, and the certainty that the rules were priced for other people. Aimed at office-holders, boardrooms and the structurally entitled — the face that expects exemption."],
    ["THE NARCISSIST", "The mirror is the audience. Cannot act unless the room is watching."],
    ["THE PROSTITUTE", "The Sell-Out archetype: monetises access, principle, platform or endorsement to the highest bidder. Never a claim about anyone's sexual conduct."],
])

CODEX_NOTE = ("p", "The Codex is not flavour text — it is a compliance primitive, and it binds to the NUMBER, not to the label. A persona price and its Codex definition render as ONE INDIVISIBLE UNIT — \"THE PROSTITUTE 68%\" is never displayed without the definition attached to it. This is enforced at type level rather than by style guide: the price component takes a CodexDefinition prop and will not compile without one. Every face carries codexName and broadcastName;PERSONA_DISPLAY_MODE=\"broadcast\" swaps THE PROSTITUTE → THE SELLOUT, WHITE RICE → THE THERMOSTAT and THE MEGALOMANIAC → TOO BIG TO FAIL for app stores, ad networks and restrictive jurisdictions without forking the product.")
CODEX_NOTE_3 = ("p", "WHY THE NUMBER AND NOT THE LABEL. The quantification is the actionable assertion. \"Some people think he sold out\" is opinion; \"THE PROSTITUTE 68%\" reads as a finding, and a finding is what gets read aloud in a courtroom. The FTC's four P's — prominence, presentation, placement, proximity — measure proximity against THE CLAIM, and here the claim is the figure. \"Unavoidable\" is the operative word: never behind a click, tap, hover, expansion or scroll. Courts through 2026 have been scrutinising algorithmic output directly rather than assuming platform immunity covers it, so a disclaimer that is technically present but practically skippable buys nothing. A snapshot test enforces the binding so it cannot regress silently.")
CODEX_NOTE_2 = ("p", "Two of the three aliases are better names on the merits, not merely safer ones, because they name the MEASURED BEHAVIOUR rather than the judgement. THE THERMOSTAT is an instrument that takes the room's temperature and matches it — exactly the near-zero sentiment intensity and non-answer act-class that define White Rice. TOO BIG TO FAIL is the same trick on the risk class: the Megalomaniac must concentrate (single-market cap per leg, all-in, no diversification) and takes the Shield recovery haircut to the 28.8% floor — maximum concentration against minimum backstop, which IS too-big-to-fail structure. The alias and the risk class are the same object.")

LUNAR_CADENCE = [
    ("li", "Leg = 2 synodic months = 59.061 days (LUNAR_CYCLE_MS × 2). Dead centre of the 45–90d band and clear of the 30-day minimum-maturity floor, and it never calendar-drifts because it is astronomical"),
    ("li", "Anchored to IMMACULATE_CONCEPTION_EPOCH_MS (1979-12-08) — the cadence is uncopyable without the epoch"),
    ("li", "L_θ = 1.075 − 0.075·cos(2πφ) ∈ [1.00, 1.15] modulates settlement — #getLunarPhaseMultiplier; #getLunarIllumination drives the dial face"),
]

MPP_PRICING = [
    ("li", "Bonding, not LMSR: P = P_floor · (1 + slope·ln(1+C)) · M^2.23 · S(t) — mpp-math.ts#calculateMppPrice"),
    ("li", "S(t) = max(0, 1 − elasticity·t/t_max) — #calculateSlippageCushion, a flash-loan and governance-window guard the LMSR families do not have"),
    ("li", "Conviction accrues C(t) = C_max·(1 − e^(−αt)) — #calculateConviction, with α set per face (Perp 1) or per trend (Perp 2)"),
    ("li", "Deliberately NOT DL-LMSR. Gossip-Cop and Perpetual Epiphanies are both LMSR families; changing the market maker is what makes this a structurally different instrument rather than a re-themed one"),
]

# ── PERP 1 — FIVE FACES ──────────────────────────────────────────────────────

FIVE_FACES = [
    ("brand", "MΛDHAT'S GAMBIT"),
    ("title", "FIVE FACES"),
    ("sub", "Perpetual Persona Decomposition — Saint · White Rice · Megalomaniac · Narcissist · Prostitute"),
    ("meta", "Product Sheet + Technical Development Scope  |  Maths from docs/maths/MAD_GAMBIT_MATHS_ENGINE.html  |  v0.2  |  August 2026"),

    ("h1", "1. Product Overview"),
    ("p", "Five Faces is a semi-continuous custom perpetual on a five-persona simplex — but the bet is not which mask a subject is wearing. The bet is the gap between the mask they are wearing today and the one that is permanently theirs."),
    ("p", "The simplex is decomposed: every face's conviction is split into a permanent component and a transitory shell, and both layers trade separately. Everyone has a permanent face and a face they are wearing today. Five Faces prices the distance between them."),
    ("p", "Tagline: \"Buy the position. You can't buy the face.\""),
    ("p", "Core Loop: SUBJECT → CODEX → OPEN SIMPLEX → DECOMPOSE → CONVICT (permanent or transitory) → SHIELD → SLIP/CROWN → MINT PORTRAIT → ROLL LEG → CONTINUE"),
    ("p", "Classifier: new primary type=\"faces\", gated on perpEligible && horizonDays >= 365 && personaEligible, evaluated ahead of gossipcop so a persona-bearing subject graduates to a decomposed simplex rather than a binary gossip perp. Subjects are not limited to people: brands, institutions, AI labs, frontier models, DAOs, franchises and whole industries all wear masks."),

    ("h1", "2. The Mask Codex (locked definitions — rendered at bet time)"),
    MASK_CODEX,
    CODEX_NOTE,
    CODEX_NOTE_3,
    CODEX_NOTE_2,

    ("h2", "2.1 Broadcast aliases and catchphrases"),
    ("table", [
        ["Face (codex — canon, on-chain)", "Broadcast alias", "Catchphrase (flavour only)"],
        ["THE SAINT", "—", "\"I'd like to thank myself for being so brave.\""],
        ["WHITE RICE", "THE THERMOSTAT", "\"I think everyone makes a great point.\""],
        ["THE MEGALOMANIAC", "TOO BIG TO FAIL", "\"Aaaand it's gone.\""],
        ["THE NARCISSIST", "—", "\"Anyway, back to me.\""],
        ["THE PROSTITUTE", "THE SELLOUT", "\"This roast is sponsored by—\""],
    ]),
    ("p", "The codex name in column one is canon: it is what ships on-chain with the market criteria and what the Codex definition attaches to. The alias is a display swap only. TOO BIG TO FAIL and its catchphrase are founder-confirmed (Aug 2026); the other four catchphrases are proposed to complete the set and are trivially swappable without touching anything structural."),
    ("p", "CATCHPHRASES ARE FLAVOUR ONLY and the boundary is load-bearing: they render in the roast feed, on card art and in the MADHAT'r's voice, but NEVER on a stakeable label, never in resolution copy, and never on-chain. They therefore sit outside the Codex compliance surface entirely and carry no legal weight — which is exactly why they are allowed to be funny. Implementation mirrors the existing QUIPS map in zliar-meter.tsx: a per-key string map rendered adjacent to an instrument, not part of it."),

    ("h1", "3. Canonical Constants (unchanged — gambit-game-math.ts#PLATFORM)"),
    CANONICAL_CONSTANTS,
    ("p", "Nothing here changes a canonical constant. Five Faces is additive: a new market shape (a decomposed n=5 simplex) and a new tradeable stack, running on locked maths."),

    ("h1", "4. The Decomposition — core maths"),
    ("h2", "4.1 Splitting the simplex"),
    ("p", "Run bayesian-conviction.ts#cgarchUpdate PER FACE. CGARCH separates long-run from short-run variance: q_t = ω + ρ(q_t−1 − ω) + φ(ε² − σ²), then σ²_t = q_t + α(ε² − q_t−1) + β(σ²_t−1 − q_t−1). Project each face's permanent component q back onto the simplex and renormalise, and the transitory shell is what remains:"),
    ("li", "p⃗(t) = p⃗_perm(t) + p⃗_trans(t), with Σ p⃗ = 1 preserved through re-projection"),
    ("li", "PROJECT ONTO THE CAPPED SIMPLEX — one operation, not two. Clamping to [0.02, 0.88] and then renormalising is NOT idempotent: renormalisation pushes clamped coordinates back outside the band, and iterating clamp-renormalise is not guaranteed to converge. The correct primitive is a single exact projection onto {p : Σp = 1, 0.02 ≤ pᵢ ≤ 0.88}"),
    ("li", "USE THE EXACT ALGORITHM — Wang & Carreira-Perpiñán, \"Projection onto the capped simplex\" (arXiv:1503.01002), which solves it exactly with reference MATLAB and C++ implementations. It is O(D²) against O(D log D) for the uncapped simplex, and at D = 5 that distinction is meaningless: exactness is free here, so there is no argument for approximating. The Foundry invariant asserts EXACTNESS, not convergence — a projection that only converges is a projection that can fail to"),
    ("li", "THE RECORD book — long the permanent layer. Pays if the trait embeds"),
    ("li", "THE PHASE book — long the transitory layer. Pays if it burns off"),
    ("p", "Perpetual by construction, not by fiat: ρ < 1 means the permanent component mean-reverts toward ω asymptotically and never arrives in finite time. There is no terminal value, therefore no terminal market. That is the mathematics, not a product decision — and it is the cleanest compliance position available to a perpetual."),

    ("h2", "4.2 THE DIVERGENCE — the money object"),
    ("p", "Take the Shannon entropy of each layer, bounded [0, ln 5 = 1.6094], and subtract:"),
    ("li", "H_perm — entropy of the permanent simplex. Low means a coherent person underneath; high means there may be nobody home"),
    ("li", "H_trans — entropy of the transitory shell. How noisy this particular leg is"),
    ("li", "D = H_trans − H_perm — the gap between today's mask and the core"),
    ("p", "D positive and wide: the crowd is loudly confused about someone whose core is actually consistent — the mean-reversion trade. D negative: the crowd is confidently agreed about someone whose core is unstable — the crash trade. D is the first tradeable on this platform that prices CROWD ERROR rather than crowd belief, and it is the single number the whole product hangs on."),

    ("h2", "4.3 Persistence ρ⃗ and asymmetry γ⃗ — the nuance"),
    ("p", "Two per-face vectors turn a generic filter into a persona instrument."),
    ("table", [
        ["Face", "ρ (persistence)", "Implied half-life ln(0.5)/ln(ρ)", "Reading"],
        ["THE SAINT", "≈ 0.940", "≈ 11 legs", "Virtue is forgotten fastest"],
        ["WHITE RICE", "≈ 0.960", "≈ 17 legs", "Nothing to remember"],
        ["THE NARCISSIST", "≈ 0.985", "≈ 46 legs", "The audience has a long memory"],
        ["THE MEGALOMANIAC", "≈ 0.990", "≈ 69 legs", "Empires are remembered"],
        ["THE PROSTITUTE", "≈ 0.995", "≈ 138 legs", "A sell-out is never forgiven"],
    ]),
    ("p", "Same event, twelve legs of decay or a hundred and thirty-eight, purely by which face it lands on. That single table is the product's most legible idea."),
    ("p", "The asymmetry vector γ⃗ comes free: bayesian-conviction.ts#egarchLogVar already ships γ = −0.08 leverage, so bad news raises variance more than equivalent good news. Made per-face and explicit, it states the thing plainly — REDEMPTION IS MATHEMATICALLY SLOWER THAN DISGRACE. That is not a slogan bolted on; it falls out of a function already in the repository."),

    ("h2", "4.4 Implied temperature — a two-factor surface"),
    ("li", "gambit-game-math.ts#calculateSoftmax gives P(i) = e^(V_i/τ) / Σ e^(V_j/τ); τ is the temperature the code calls the crowd's decisiveness slider"),
    ("li", "Invert it (Newton solve) against each observed layer for τ_perm and τ_trans — implied volatility, for persona markets"),
    ("li", "That yields a τ surface across subjects, a τ term structure across legs, and a τ smile across the five faces. The platform currently has NO volatility product; this is one"),

    ("h2", "4.5 COMMIT-AND-FREEZE — the settlement parameters"),
    ("p", "ρ⃗ and γ⃗ decide which side of THE RECORD book wins. They are set by the house, in a market the house takes 1.88% from. Left secret AND mutable, that is not a prediction market — it is a house game with a settlement dial, and it is the single largest structural objection anyone can raise against this product."),
    ("p", "The fix does not require publishing them. It requires making them UNCHANGEABLE and PROVABLY SO:"),
    ("li", "AT MARKET OPEN — commit keccak256(abi.encode(ρ⃗, γ⃗, α⃗, version, nonce)) on-chain. The commitment is public; the values stay proprietary and server-side"),
    ("li", "AT EVERY CROWNING — settlement submits an EIP-712 typed, signed parameter set. The contract verifies BOTH the signature and the hash-match before it will settle. A mismatched parameter set cannot settle at all"),
    ("li", "FROZEN FOR THE LIFE OF THE POSITION — every position opened under a commitment settles under that commitment. A revised parameter set opens a NEW market epoch and can never apply retroactively to open positions"),
    ("li", "REVEAL ON DISPUTE OR AT CLOSE — reuse contracts/src/MADOptimisticOracle.sol unchanged: assertOutcome with a $MADx bond, a liveness window, dispute, then settle. The disputer's bond is the thing that makes the commitment worth checking"),
    ("li", "FOUNDRY INVARIANT — no settlement may execute against a parameter hash other than the one committed at position open. This is the invariant that carries the whole argument, so it is fuzzed, not merely unit-tested"),
    ("p", "WHY THIS IS NOT OPTIONAL POLISH. The CFTC's proposed prediction-market rule (published 10 June 2026) is aimed at contracts vulnerable to manipulation, and eleven states have live proceedings against prediction-market operators. A contract whose settlement parameter is secret and house-changeable is close to the paradigm case of what that rule is written to catch. Commit-and-freeze moves this family from arguably-manipulable to provably-not, at the cost of one hash and one signature check per leg."),
    ("p", "PHASE 4 UPGRADE — zkML. Commit-and-freeze proves the parameters did not change; it does not prove the decomposition was computed correctly on them. A zero-knowledge proof of the per-face CGARCH, entropy pair and τ inversion closes that gap without revealing ρ⃗ at all. Feasibility is not speculative: production zkML shipped through 2026 for sub-1B-parameter models, and a full GPT-2 inference has been proven end to end. Five faces and a handful of scalar operations sits orders of magnitude below that ceiling — this family is an unusually good fit for the technique, not a stretch application of it."),

    ("h1", "5. Market Structure & Cadence"),
    *MPP_PRICING,
    *LUNAR_CADENCE,
    ("li", "THE CROWNING — at leg close the dominant PERMANENT face is crowned. You crown who they are, not who they seemed"),
    ("li", "THE SLIP — a Divergence blowout: D breaks its band, meaning today's mask has detached from the core. Position caps open for one leg-eighth and the event is tagged on-chain as slip-flow. Math-native trigger; no verdict oracle required"),
    ("li", "Position cap per face: δ = π × Multiplier × √ConvictionStake — #calculateDeltaLimit, applied PER FACE PER LAYER so no single holder can own the portrait"),
    ("li", "Kelly: half-Kelly default — #kellyFraction(pWin, netOdds, 0.5); the neglected faces naturally carry the fat odds"),
    ("li", "Perpetual invariant: no face may price below 0.02 or above 0.88 in either layer. A persona market that fully resolves has stopped being perpetual — the floor and ceiling are what keep every face permanently tradeable"),
    ("li", "THE CEILING ARBITRAGE — say it out loud rather than discover it. When the honest read is 0.97 on one face, the book shows 0.88 and the residual 0.12 sits on faces nobody believes in. That gap is free money to whoever takes the other side, and while transfer is closed (§9) the BOND funds it. This is the running cost of the perpetual invariant, not a bug in it: the alternative is a market that resolves and therefore stops being a perp. Size it before Phase 2, cap total boundary exposure per subject, and monitor it as a line item rather than letting it surface as unexplained bond drawdown"),

    ("h2", "5.1 THE EXIT VALVE — redemption against the bond"),
    ("p", "Two good decisions combine into a bad one. Lunar legs run 59.061 days and ERC-1155 transfer is closed at launch (§9), so without a third mechanism a launch user cannot leave a position for up to two months, in a market whose settlement they cannot follow. That is a churn engine, and it also quietly corrupts the headline retention metric (§11)."),
    ("p", "The valve is REQUEST → COOLDOWN → REDEEM AGAINST THE BOND, and almost all of it already exists."),
    ("li", "WRAPPER — reuse the Shield unstake lifecycle verbatim: #requestShieldUnstake, #calculateShieldReturnWindow (2–24h, scaled by position size), #isShieldUnstakeComplete, #shieldReturnCountdown and the ShieldStatus union. Same state machine, same countdown UI, price locked at request time. Nothing new is invented; the exit reads exactly like the unstake users already know"),
    ("li", "THE COOLDOWN IS THE GUARD — a size-scaled delay between requesting and redeeming is what stops the valve becoming a flash-exit vector across a Slip. Larger positions wait longer, which is already how #calculateShieldReturnWindow behaves"),
    ("li", "MECHANISM — redeem against the MPP bond at #calculateMppPrice, minus an exit penalty that DECAYS ACROSS THE LEG: steep at open, approaching zero near the Crowning. Early exit is expensive because early exit is the one that free-rides on other people's conviction; late exit is nearly free because by then you have carried the leg"),
    ("li", "THE BOND IS THE COUNTERPARTY — which is the whole point. An order book thins exactly when everyone wants out; a bonding curve cannot. Exit is always available at SOME price, and the price is a published function rather than whoever happens to be bidding"),
    ("li", "This does not reopen the transfer question. Redemption burns the position against the bond; it does not make positions transferable to third parties. §9's closed-transfer ruling stands untouched"),

    ("h1", "6. THE TRADEABLE STACK"),
    ("p", "Four layers, three token standards, one rule: positions are liquid and open, reputation is soulbound. Money moves; character does not."),

    ("h2", "6.1 L1 — POSITIONS (ERC-1155 conditional tokens)"),
    ("li", "One token id per (subject, leg, face, layer) — five faces × two layers = 10 ids per subject-leg"),
    ("li", "Standard conditional-token pattern (Gnosis CTF lineage). Transferable, wallet-native, and tradeable on ANY ERC-1155 venue without platform permission"),
    ("li", "Natively fractional and bundle-able. A DIVERGENCE BASKET — long D across twenty subjects — is a bundle contract over existing ids, so an index product costs no new market infrastructure"),
    ("li", "Positions are the only fully open object in the stack. Everything above this layer is either provenance or soulbound"),

    ("h2", "6.2 L2 — THE PORTRAIT (ERC-721, minted every Crowning)"),
    ("li", "At each leg close the subject's full state mints as a portrait: permanent simplex, transitory shell, D, τ_perm/τ_trans, crowned face, leg index, and lunar illumination at settlement"),
    ("li", "One per subject per leg. FOREVER — the series never stops minting and has no cap"),
    ("li", "Rarity is EMERGENT, NOT ASSIGNED. A Slip leg is rare because Slips are rare; a leg where H_perm collapsed to near zero is rare because coherence is rare. Scarcity is a measured market event, never a trait table — the most honest rarity model available to an NFT series"),
    ("li", "Because the mint is deterministic from settlement state, the portrait is independently verifiable against chain history — for as long as its payload remains readable. See 6.2.1: for named individuals that qualifier is load-bearing, and the weaker claim is the honest one"),

    ("h2", "6.2.1 TWO-TRACK PORTRAITS — the EDPB constraint"),
    ("p", "EDPB Guidelines 02/2025, version 2.0 adopted 7 July 2026, recommend not registering clear text, ENCRYPTED, or HASHED personal data on a blockchain — encrypted personal data is still personal data, and the store-a-hash-on-chain pattern that most NFT projects assume is safe is explicitly disfavoured. A portrait of a NAMED LIVING PERSON'S character reading, minted permanently to a public chain, is squarely what that guidance is written about."),
    ("p", "The constraint binds on one track only, so the design splits rather than degrades:"),
    ("table", [
        ["Subject class", "Portrait design", "Rationale"],
        ["Brands · institutions · models · industries · indices", "UNCHANGED — full payload on-chain, fully verifiable forever", "No personal data, therefore no GDPR surface. Emergent rarity works exactly as specified"],
        ["NAMED LIVING INDIVIDUALS", "On-chain: opaque subjectId, leg index, ciphertext pointer, token id — and nothing else. No name, no likeness, no persona label, no persona values. Off-chain: the payload under AES-256, one key PER SUBJECT", "Keeps the token, the series and the provenance while holding no personal data on a public chain"],
    ]),
    ("li", "ERASURE = KEY DESTRUCTION. An upheld erasure request destroys that subject's key, with an auditable destruction log. The token survives, its position in the series survives, its provenance survives — the link to the person does not. EDPB, the UK ICO and CNIL all recognise crypto-shredding as valid erasure given strong encryption, irreversible destruction and auditability"),
    ("li", "THE HONEST QUALIFIER — for named-subject portraits, \"independently verifiable against chain history\" holds only while the key lives. After erasure the token is provably part of the series and provably unreadable. Say that plainly rather than leaving the stronger claim standing; a collector who discovers the limitation later is a collector who stops trusting the whole series"),
    ("li", "EMERGENT RARITY SURVIVES — the Slip, the Crowning and the leg index are market events recorded on-chain independently of the payload, so a Slip-leg portrait is still provably a Slip-leg portrait. What erasure removes is WHOSE it was, which is exactly the property that should be removable and the only one that should"),
    ("li", "PER-SUBJECT keys, not per-token: one erasure request must reach every portrait of that person across every leg, in one operation. Per-token keys would turn a single request into an unbounded sweep and guarantee a miss"),

    ("h2", "6.2.2 STANDING UP THE REGISTRY — what \"live\" actually requires"),
    ("p", "The registry gates Phase 4, so \"live\" needs a definition somebody can sign off against rather than a vibe. Six workstreams, all of which must be complete and TESTED before the first named-subject portrait mints."),
    ("table", [
        ["#", "Workstream", "Done means"],
        ["1", "Key custody", "Envelope encryption: a per-subject AES-256-GCM data key wrapped by a KEK in an HSM-backed KMS. Requires FIPS 140-2 L3 (or better) backing, an irreversible destroy primitive, and immutable audit logging of every destruction"],
        ["2", "Ciphertext store", "Deletable object storage — object-lock OFF, versioning off or lifecycle-purged, no CDN edge caching of payloads. Explicitly NOT IPFS, Arweave or any content-addressed immutable store, which would recreate the exact problem on a different substrate"],
        ["3", "Registry contract", "MADPortraitKeyRegistry.sol deployed: subjectId ↔ keyRef binding plus a KeyDestroyed(subjectId, timestamp, reason) event. References and events only — never key material"],
        ["4", "Subject identity map", "The real-person ↔ subjectId binding, off-chain and mutable, WITH ITS OWN ERASURE PATH. Easy to miss and fatal if missed: destroying the payload key while retaining the identity map still leaves personal data on the books"],
        ["5", "Legal instruments", "DPIA (Art. 35 — systematic profiling of individuals at scale using novel technology is squarely in scope), Art. 30 records, a named controller, a documented lawful basis with an LIA, and a written retention schedule"],
        ["6", "Tested destruction drill", "A full erasure executed end-to-end in staging, producing an auditor-readable log. Untested destruction is not destruction"],
    ]),
    ("p", "ONE HONEST CONSTRAINT ON THE SLA. Managed KMS destroy primitives carry a mandatory waiting period — roughly 7–30 days on AWS, 24 hours on GCP — before key material is actually gone. That window is a deliberate safety net against accidental or malicious destruction, and it is not removable. So the published erasure SLA must state a window rather than promise instant erasure, and the audit log must record both the request time and the irreversible-destruction time. Promising \"immediate\" would be a commitment the infrastructure cannot honour."),

    ("h2", "6.2.3 THE LAPSE — the hold-then-release failsafe"),
    ("p", "The governing principle inverts the usual default: SILENCE DESTROYS. Most retention systems fail open — data lingers because nobody remembered to delete it, and the failure mode of neglect is accumulation. THE LAPSE fails closed, so the failure mode of neglect is erasure."),
    ("li", "BORN WITH AN EXPIRY — every per-subject key is created with a TTL and a scheduled destruction date. There is no such thing as a key that lives by default"),
    ("li", "HOLD — the key is RENEWED, once per lunar leg, only while an affirmative condition still holds: the subject clears the §9.1 eligibility bar, the market is live, and the retention basis still applies. Renewal is an action someone or something must take"),
    ("li", "RELEASE — destruction fires automatically on ANY of: TTL expiry without renewal · subject delisted · erasure request upheld · the renewal service failing beyond a set number of cycles"),
    ("li", "Renewal is per-leg, so a subject who drops out of eligibility has their key expire within at most one leg (59.061 days) rather than lingering indefinitely"),
    ("li", "Destruction emits an on-chain event — the EVENT, never the data — so the audit trail is as durable as the token it refers to"),
    ("p", "THE ABANDONMENT CASE, which most designs miss entirely. If MAD Gambit stops operating — funding ends, the team disperses, the renewal job is switched off — the keys are not renewed and the payloads self-erase on schedule. The data does not sit in a forgotten bucket forever waiting for a breach. A retention design that only works while the company is healthy is not a retention design; THE LAPSE is specified so that the correct thing happens precisely when nobody is watching."),

    ("h2", "6.2.4 THE INTERLOCK — redundancy against the sequencing slip"),
    ("p", "The slip to prevent: a named-subject portrait mints BEFORE the registry is live, putting personal data on a public chain permanently. The asymmetry that justifies every barrier below is simple and absolute — OFF-CHAIN DATA CAN BE CRYPTO-SHREDDED; ON-CHAIN DATA CANNOT BE DELETED, EVER. THE LAPSE protects the off-chain payload. Nothing protects a payload that reaches the chain. So the barrier must live on the side where recovery is impossible, and it must not be procedural."),
    ("table", [
        ["Layer", "Barrier", "Enforced by"],
        ["1 — primary", "MADPortrait.mint() REVERTS for any subject flagged as a named individual unless MADPortraitKeyRegistry returns a non-zero keyRef. Registry unset, unreachable or zero → the mint cannot succeed", "The chain itself"],
        ["2", "The portrait metadata builder takes a discriminated union — InstitutionalSubject | NamedIndividualSubject — where the named variant requires a branded CiphertextPointer that only portrait-vault.ts can construct, and only after a confirmed key write", "The type checker (won't compile)"],
        ["3", "CI on every PR: (a) for every named-individual fixture, assert the on-chain payload contains no name, no persona label and no persona values; (b) a canary that attempts a named mint with the registry disabled and asserts revert", "CI (blocks merge)"],
        ["4", "The Phase-4 deploy script refuses to deploy MADPortrait.sol unless MADPortraitKeyRegistry is already deployed and answering on the target chain", "Deploy tooling (ordering, not runbook discipline)"],
        ["5 — last resort", "PAUSE_GUARDIAN halts new conviction platform-wide (§9.1)", "A separate key, not timelocked"],
    ]),
    ("p", "A REVERT, NOT A WARNING. Layer 1 is specified to fail the transaction rather than log and continue, because a mint that succeeds with a warning attached is a mint that has already put personal data on a public chain — at which point the warning is a record of the harm, not a prevention of it. Layers 2 through 4 exist so that the chain-level revert is the LAST line rather than the only one: a barrier that only fires in production is a barrier that gets discovered by an incident."),
    ("p", "Layers 1, 2 and 3 are automated and independent — a single human error, a single bad deploy or a single missed review cannot clear all three. Layer 4 removes ordering from the runbook, which is the step most likely to be skipped under launch pressure. That is the redundancy: not one strong control, but four that fail differently."),

    ("h2", "6.3 L3 — ATTESTATIONS (ERC-5192 soulbound; POAP-compatible)"),
    ("li", "Non-transferable proof of conviction history — the reputation layer: \"held the permanent Saint through the Slip of Leg 14\", \"called the Divergence within 5%\", \"crowned the same face 8 legs running\""),
    ("li", "Milestone thresholds reuse VRS_TRIGGERS [5, 8, 13, 21, 34] and #streakReward, so the attestation ladder is Fibonacci and already defined"),
    ("li", "POAP proper lives on Gnosis Chain; on Base/Arbitrum the native equivalent is ERC-5192 (minimal soulbound NFT), with an optional POAP mirror purely for the social/collector layer"),
    ("li", "Soulbound is load-bearing, not decorative: it is exactly what stops a whale buying a track record. In a persona market, a purchasable reputation would void the entire premise"),

    ("h2", "6.4 L4 — TOKEN-BOUND ACCOUNTS (ERC-6551) — the composability unlock"),
    ("li", "Give every MADCard a token-bound account so the CARD OWNS ITS OWN HISTORY — its portraits, its attestations, its position receipts"),
    ("li", "Sell the card and the entire provenance travels with it, atomically, without a migration step"),
    ("li", "Makes the existing card-evolution.ts ladder on-chain-legible: evolutionLevel L1–L4, Golden Aura, Affliction, 48h Clown state, and sagaContributions (madConvDelta, memesContributed, liesCalled, garchEventsSurvived, calibrationScore) become inspectable by any third party"),
    ("li", "This is the standard that makes \"living cards\" a real object rather than a database row with art attached"),

    ("h2", "6.5 Open tradeables — the honest feasibility answer"),
    ("p", "Yes, it is possible, and the position layer should be genuinely open. Three consequences must be designed for rather than discovered later."),
    ("table", [
        ["Consequence", "Why", "The design response"],
        ["Royalties are not enforceable", "ERC-2981 is a signal, not a guarantee; major venues made creator royalties optional", "Do NOT build revenue on secondary royalties. Revenue stays 1.88% primary + Shield premiums + packs. Secondary is distribution, not income"],
        ["Open secondary arbitrages the bond", "Free 1155 trading lets external price diverge from the MPP curve", "Treat as healthy — arbitrage keeps the bond honest and deepens liquidity — but #calculateSlippageCushion must be parameterised for it. This is a live risk-engine question, not a footnote"],
        ["The compliance surface widens", "Freely transferable outcome positions on open venues read differently to regulators than closed in-app conviction", "Counsel review before the position layer opens. Do not assume the in-app framing transfers"],
    ]),
    ("p", "One knock-on: open tradeability dissolves the Prostitute class's exclusive right to sell a position mid-leg, since everyone can. Replace the privilege with FEE TREATMENT — secondary royalty is set at 4.8% (ERC-2981), and the Prostitute face takes the royalty share on positions it originated. The archetype survives contact with open markets, expressed economically instead of by gatekeeping: selling out still pays, it just costs the card economy."),
    ("p", "Two honest notes on the 4.8%. It sits deliberately under the 4.9% Furnace burn cap so the two never invert, keeping the eights-and-nines numerology intact. And per the table above it is BEST-EFFORT — venues that ignore ERC-2981 pay nothing, so 4.8% is the ceiling of what may be realised, never a revenue line to forecast against. Since transfer is closed at launch (§9), this parameter is dormant until Phase 5 and can be retuned before it ever binds."),

    ("h2", "6.6 What each layer is actually for"),
    ("table", [
        ["Layer", "Standard", "Transferable", "Purpose"],
        ["Positions", "ERC-1155", "Yes — fully open", "Liquidity, price discovery, index construction"],
        ["Portraits", "ERC-721", "Yes", "Provenance and collecting; emergent rarity"],
        ["Attestations", "ERC-5192 (+ POAP mirror)", "No — soulbound", "Reputation that cannot be bought"],
        ["Cards", "ERC-721 + ERC-6551 TBA", "Yes, with history attached", "Identity container; carries the other three"],
    ]),

    ("h2", "6.7 Deployment topology (chain ruling, Aug 2026)"),
    ("table", [
        ["Chain", "Carries", "Why"],
        ["Arbitrum Nova (42170)", "Gameplay — leg state machine, conviction accounting, decomposition settlement, Crownings, Slips", "High-frequency, low-value writes. AnyTrust economics suit a market that re-settles every utterance"],
        ["Arbitrum One (42161)", "The ENTIRE token stack — positions, portraits, attestations, cards + TBAs — alongside MADShieldVault, MADStaking and $MADx", "Value and provenance live together. See the constraint below"],
        ["HyperLiquid (HyperEVM)", "Secondary distribution and liquidity venue, Phase 5+ alongside open transfer", "EVM-compatible so the standards port unchanged. A venue, never the canonical record"],
    ]),
    ("p", "THE CONSTRAINT THAT DECIDES THE SPLIT — ERC-6551. A token-bound account can only hold assets on its own chain. If cards and their TBAs live on One while attestations mint on Nova, the card CANNOT own its own history, and the headline property of L4 silently breaks. So the four token layers stay together on Arbitrum One, gameplay runs on Nova, and Nova emits settlement events that trigger the One-side mints. Splitting the token stack across chains to save gas would cost the single most valuable structural property in the product."),
    ("p", "Two smaller notes. The ERC-6551 registry is a CREATE2 singleton at an identical address on every EVM chain, which makes multi-chain addressing trivial but does NOT solve the cross-chain asset problem above. And provenance must never fragment: when HyperLiquid comes online as a venue, portraits and attestations still resolve to Arbitrum One as the source of truth, or a collector's history becomes chain-dependent and therefore unverifiable."),
    ("p", "CONSEQUENCE OF §6.2.1 — the topology ruling is unaffected, but WHAT THE TOKEN CARRIES changes. Arbitrum One is public, so for named individuals it holds only the pseudonymous subjectId and a ciphertext pointer; the payload lives off-chain under a per-subject key. This does not move the token stack off One and does not weaken the ERC-6551 argument — a token-bound account holds the token, and the token is still on One. It does mean the portrait key registry is infrastructure that must exist BEFORE the first named-subject portrait mints, which puts it in front of Phase 4 rather than inside it."),

    ("h1", "7. MAD Shield on a decomposed simplex"),
    ("li", "Premium: Stake × P(win) × √Volatility × SafetyMargin(0.35), clamped 2–4% — #calculateShieldPremium, unchanged"),
    ("li", "Product insight worth marketing: across ten books (5 faces × 2 layers) P(win) is structurally low, so the premium lands near the 2% floor for most positions. Shield is CHEAPER here than anywhere else on the platform"),
    ("li", "Recovery 28.8% / 40% / 60% — #shieldRecovery, #calculateShieldPayoutFull/Tiered; φ-ratio variant #shieldPhiRatio for extreme-volatility legs"),
    ("li", "Shield covers the loss on your face AND LAYER only. Hedging permanent against transitory on the same face is legal, cheap, and precisely the trade the Divergence book exists to price"),
    ("li", "Framing unchanged: loss mitigation, never insurance, never a subsidy"),

    ("h1", "8. Example markets"),
    ("li", "A top-5 AI lab founder — permanent Megalomaniac vs transitory Saint; D over four legs"),
    ("li", "A legacy media institution — is the White Rice permanent, or is it a phase before capture?"),
    ("li", "A celebrity wellness brand — Saint-to-Prostitute permanent drift index"),
    ("li", "A frontier model's own public persona — the first non-human simplex; H_perm is a genuinely open question"),
    ("li", "A crypto exchange twelve months after a regulatory settlement — γ⃗ asymmetry in live testing"),
    ("li", "A sports franchise ownership group through a relocation fight — Slip candidate"),
    ("li", "DIVERGENCE BASKET — long D across the twenty highest-volume subjects, as a single bundled position"),
    ("p", "These are written as subject CLASSES. Named current public figures are in scope from launch (§9.1), and named markets are expected to carry the majority of volume — the classes above are how the sheet stays readable, not a scope limit. Every named subject must clear the §9.1 eligibility bar with its evidence stored alongside the market criteria."),

    ("h1", "9. Compliance rails"),
    ("p", "This family is intentionally provocative; that is a product decision. Provocation is priced in, legal exposure is not. Four of the five names are opinion-coded archetypes with long satirical precedent. One is not: applied to a named living person, THE PROSTITUTE carries materially more defamation and harassment exposure than the other four combined."),
    ("p", "FOUNDER DECISION (Aug 2026): named current public figures ARE in scope at launch, and Five Faces ships ahead of Zeitgeist. That is the highest-exposure configuration available — the character-assigning product, on real named people, first, without Zeitgeist having first proven the Codex on subjects that cannot sue. The decision is recorded as made; the rails below are correspondingly tightened from advisory to launch-gating, and §9.1 adds three controls that did not exist when named subjects were out of scope."),
    ("li", "CODEX AT BET TIME — the locked definition renders adjacent to every stakeable label and ships on-chain with the criteria. THE PROSTITUTE is defined in-product as the Sell-Out archetype and explicitly disclaimed as a claim about sexual conduct"),
    ("li", "OPINION FRAMING IN RESOLUTION — criteria read \"measured persona-perception decomposition\", never \"did X do Y\". The market prices a reading, not a fact, and no leg may resolve on an unadjudicated allegation"),
    ("li", "SUBJECT GATE — public figures acting in a PUBLIC capacity, brands, and institutions. Hard-blocked with no override: private individuals, minors, any persona-to-protected-class mapping, and any conduct outside the subject's public role (family, health, sexuality, private relationships) regardless of how widely it has been reported"),
    ("li", "DISPLAY-MODE TOGGLE — PERSONA_DISPLAY_MODE swaps to broadcastName for app stores, ad networks and restrictive jurisdictions without forking the product"),
    ("li", "TRANSFER CLOSED AT LAUNCH (decided) — ERC-1155 positions are non-transferable at launch and open only in Phase 5 under counsel review. Closed-to-open is reversible; open-to-closed is not. This is the one lever that materially reduces exposure while named subjects are live"),
    ("li", "UNCHANGED RAILS — Shield is loss mitigation only; no real-world illegal outcome prediction; all criteria on-chain and in UI; 30-day minimum maturity on every leg; entertainment conviction and satire throughout"),

    ("h2", "9.1 Named-subject controls (required by the Aug 2026 decision)"),
    ("p", "Gossip-Cop names people because it asks about EVENTS. Five Faces assigns CHARACTER, which is a different legal object and needs three controls Gossip-Cop never required. All three are launch-gating, not backlog."),
    ("li", "ELIGIBILITY BAR — a named subject qualifies only on an objective, auditable threshold recorded with the market: holds or seeks public office, is an officer or director of a public company, or has a sustained national-media public role. The bar is published, the evidence is stored with the market criteria, and a subject who falls below it is delisted at the next Crowning rather than mid-leg"),
    ("li", "RIGHT OF REPLY — every named-subject market carries a standing, unmoderated response surface the subject (or a verified representative) can post to, rendered adjacent to the Waterline at equal prominence. A market that reads someone's character while giving them no channel to answer is the version of this product that gets sued"),
    ("li", "DELISTING AND APPEAL PATH — a named subject may request review; substantiated complaints halt new conviction immediately and settle open positions at the last Crowning price rather than voiding them. The path, its SLA and its outcomes are published. Complaint volume and resolution time are tracked as launch metrics, not incident reports"),
    ("li", "THE CODEX REGISTRAR — the fourth control, and the one that is a PERSON rather than a feature. The first three describe what the product does; none of them says who decides that a named subject clears the bar, at volume, with legal consequence. Every other perp on this platform is classified algorithmically by market-classifier.ts; this one is not, and pretending otherwise is how the queue ends up owned by nobody. One accountable in-house owner, a published LISTING SLA to sit alongside the delisting SLA, and a staffed queue"),
    ("p", "TRIAGE ARCHITECTURE — cheap classifier pre-screen on the objective eligibility criteria, LLM-as-judge on the ambiguous remainder, humans on the genuinely hard cases and on EVERY appeal. That is the 2026 consensus shape for trust-and-safety operations and it keeps this under one FTE at launch scale. Cost it openly: a fully-loaded moderation FTE runs roughly £30–40k in the UK and materially more in the US, so the operating cost of the named-subject decision is a real number that should appear on the day the decision is made rather than a year later."),
    ("p", "DSA-SHAPED FROM DAY ONE — build the notice-and-action mechanism, a trusted-flagger priority lane, and published moderation statistics including error rates, before the thresholds bind. Two reasons beyond compliance: the EU becomes a switch-flip rather than a re-architecture, and the transparency report doubles as the contemporaneous audit trail that defends the product if a complaint ever escalates. A platform that can show its own error rate is in a very different position from one that cannot."),
    ("p", "PAUSE_GUARDIAN — a role that halts new conviction platform-wide, deliberately NOT behind the governance timelock. Timelocks exist to delay parameter changes so the community can react; an emergency stop must not be delayed for the same reason a fire alarm is not on a timer. Precedent exists but is insufficient: contracts/src/MADMarketFactory.sol already inherits OpenZeppelin Pausable with pause()/unpause() gated onlyOwner. That couples the emergency stop to the owner key, which is both a single point of failure and the wrong custody model. This needs a SEPARATE role with a separate key, able to halt but not to change anything."),
    ("p", "Counsel review moves from a Phase 5 gate to a LAUNCH gate, and covers the eligibility bar, the Codex text, the resolution copy, and the right-of-reply design before the first named market opens. THE PROSTITUTE applied to a named living person remains the single highest-risk cell in the product; the broadcastName THE SELLOUT ships as the default display for named subjects."),

    ("h1", "10. Technical Development Scope"),
    ("h2", "10.1 Smart contracts"),
    ("li", "MADPersonaSimplex.sol — decomposed n=5 simplex, per-layer books, Σp ≈ 1 across the re-projection, face floor 0.02 / ceiling 0.88"),
    ("li", "MADFacesPerp.sol — lunar leg state machine, Crowning, Slip window, position roll, conviction compounding across legs"),
    ("li", "MADPositionToken.sol — ERC-1155 conditional positions, one id per (subject, leg, face, layer)"),
    ("li", "MADPortrait.sol — ERC-721, deterministic mint from settlement state at each Crowning"),
    ("li", "MADAttestation.sol — ERC-5192 soulbound, Fibonacci milestone ladder"),
    ("li", "NEW MADParamCommit.sol — parameter-hash registry (§4.5): commit at market open, EIP-712 verify at each Crowning, epoch rollover on revision, reveal path wired to MADOptimisticOracle"),
    ("li", "NEW PAUSE_GUARDIAN role (§9.1) — halts new conviction platform-wide, separate key from owner, NOT timelocked. MADMarketFactory's existing onlyOwner Pausable is the precedent to extend, not to reuse as-is"),
    ("li", "NEW MADPortraitKeyRegistry.sol — per-subject key references and an auditable destruction log for §6.2.1 erasure. Holds references and events only; never key material"),
    ("li", "ERC-6551 registry integration for MADCard token-bound accounts (registry is a deployed public singleton; the work is the account implementation and the card wiring)"),
    ("li", "Reuse: MADMarketFactory, MADStaking, MADShieldVault, RiskOracle, MADOptimisticOracle"),
    ("li", "Foundry fuzz + invariants: capped-simplex projection is EXACT (not merely convergent) · Σp ≈ 1 after re-projection · monotonic cost · never insolvent · no face outside [0.02, 0.88] in either layer · permanent component never negative · D finite and signed on both sides · 1155 supply conservation across redemption AND settlement · NO SETTLEMENT AGAINST A PARAMETER HASH OTHER THAN THE ONE COMMITTED AT POSITION OPEN · exit redemption always available at some price while a leg is open · PAUSE_GUARDIAN can halt but can never alter state"),
    ("h2", "10.2 Backend"),
    ("li", "NEW persona-codex.ts — five faces carrying codexName, broadcastName and catchphrase, plus ρ⃗, γ⃗, α per face, δ and Kelly bounds. catchphrase is type-level excluded from every stakeable-label render path (§2.1); mirrors the QUIPS map in zliar-meter.tsx"),
    ("li", "NEW persona-decompose.ts — per-face CGARCH, simplex re-projection and renormalisation, H_perm/H_trans, D, implied-τ Newton inversion"),
    ("li", "NEW tradeable-registry.ts — id derivation for (subject, leg, face, layer), portrait metadata builder, attestation milestone evaluator"),
    ("li", "NEW portrait-vault.ts — per-subject AES-256 key lifecycle, branded CiphertextPointer construction (the §6.2.4 layer-2 barrier), THE LAPSE renewal/expiry scheduler, and irreversible destruction with an audit record. Keys never touch the chain and never touch a log line"),
    ("li", "NEW subject-identity-map.ts — the real-person ↔ subjectId binding with its own erasure path (§6.2.2 workstream 4). Kept deliberately separate from portrait-vault.ts so that neither can be erased while the other is forgotten"),
    ("li", "NEW position-exit.ts — the §5.1 valve: request/cooldown/redeem state machine composed from #requestShieldUnstake, #calculateShieldReturnWindow, #isShieldUnstakeComplete and #shieldReturnCountdown, plus the leg-decaying exit penalty over #calculateMppPrice"),
    ("li", "NEW param-commit.ts — EIP-712 typed-data construction for (ρ⃗, γ⃗, α⃗, version, nonce), commitment hashing, and the epoch guard that refuses to sign against a superseded commitment"),
    ("li", "NEW registrar-queue.ts — eligibility pre-screen, LLM-as-judge escalation, human queue, listing/delisting SLA timers, and the DSA notice-and-action + trusted-flagger intake (§9.1)"),
    ("li", "market-classifier.ts — add type=\"faces\" + personaEligible ahead of gossipcop; extend MarketType, buildTitle, buildResolution"),
    ("li", "Reused unchanged: mpp-math.ts (calculateMppPrice, calculateSlippageCushion, calculateConviction) · bayesian-conviction.ts (cgarchUpdate, egarchLogVar, sequentialLogOddsUpdate, brierScore, logScore) · gambit-game-math.ts (calculateSoftmax, calculateDeltaLimit, kellyFraction, lunar, Shield, splitFee, streakReward) · card-evolution.ts"),
    ("li", "APIs: POST /api/v1/faces/{codex,classify,open,allocate,decompose,divergence,slip,crown,roll,shield,exit} · /api/v1/tradeables/{position,portrait,attestation,basket} · /api/v1/registrar/{propose,screen,appeal,delist,stats} · /api/v1/params/{commit,verify,reveal}"),
    ("h2", "10.3 Frontend / app"),
    ("li", "THE WATERLINE — the hero instrument. Permanent simplex rendered below the line, transitory shell above, D as the visible gap, τ_perm/τ_trans on the bezel. Analog-dial language inherited from the Z-Liar Meter"),
    ("li", "PersonaPrice — the single component that renders a face's price. It takes a CodexDefinition prop and will not compile without one, so a price can never appear on screen detached from its definition (§2). Not a popover: a popover is exactly the skippable-disclosure pattern the FTC standard rules out"),
    ("li", "Exit drawer — request/cooldown/redeem with the live countdown and the current decaying penalty shown before commit, reusing the Shield unstake countdown component"),
    ("li", "Parameter-commitment badge on every market: the committed hash, the epoch, and whether this leg's settlement verified against it. A commitment nobody can see is a commitment nobody trusts"),
    ("li", "Half-life readout per face, in legs and in lunations"),
    ("li", "Slip takeover: full-bleed alert when D breaks its band, with the cap-unlock countdown"),
    ("li", "Crowning ceremony at leg close — permanent face crowned, portrait mint animation, Golden Aura and Affliction reveals"),
    ("li", "Tradeables drawer: positions held, portraits owned, attestations earned (visibly non-transferable), and the card TBA contents"),
    ("h2", "10.4 Phased build"),
    ("li", "Phase 1 — persona-codex + classifier extension + parimutuel decomposed markets, with the EXACT capped-simplex projection from the start. Named public figures are in scope from Phase 1 per the Aug 2026 decision, which makes the §9.1 controls (eligibility bar, right of reply, delisting path, Codex Registrar, PAUSE_GUARDIAN) Phase 1 deliverables rather than later hardening. Ship the Codex and the Waterline first; they are the product"),
    ("li", "Phase 2 — MPP bonding maker, lunar legs, Crowning, Shield integration, D as a readout, the §5.1 exit valve (it ships WITH the bond, since the bond is its counterparty), and §4.5 commit-and-freeze"),
    ("li", "Phase 3 — D as a TRADEABLE book, implied-τ surface, Slip events"),
    ("li", "Phase 4 — tradeable stack: ERC-1155 positions (closed transfer first), portrait mint, soulbound attestations, and the zkML upgrade to §4.5. HARD GATE: all six §6.2.2 workstreams complete and the destruction drill PASSED before the first named-subject portrait mints. This is a precondition of the phase, not a task inside it, and §6.2.4 layer 4 enforces the ordering in the deploy script so it cannot be skipped under launch pressure"),
    ("li", "Phase 5 — open transfer on positions (counsel-gated), 4.8% ERC-2981 royalty goes live, ERC-6551 card accounts, Divergence baskets"),

    ("h1", "11. Success Metrics"),
    ("li", "Five Faces volume ≥ 20% of platform by Y2, measured in net-new wallets rather than share, so cannibalisation of Gossip-Cop is visible"),
    ("li", "Average VOLUNTARY hold > 60 days — the denominator is positions that COULD have exited via §5.1 and chose not to. The unqualified version of this metric was unfalsifiable: with transfer closed and 59-day legs, a long hold measured the lockup rather than conviction. Once the exit valve exists the number means something, and it only means something if measured this way"),
    ("li", "Exit-valve usage between 5% and 25% of positions per leg. Below 5% suggests the penalty curve is punitive; above 25% suggests conviction is not forming and the market is being used as a trade"),
    ("li", "Key-destruction SLA: 100% of upheld erasure requests executed within the published window, with an auditable log entry per subject recording BOTH request time and irreversible-destruction time (§6.2.2). Pass/fail, not a target"),
    ("li", "THE LAPSE renewal integrity: zero keys outliving their renewal basis. Any key still readable for a delisted or ineligible subject is a failed leg, not a warning — the whole design rests on silence destroying"),
    ("li", "Interlock canary green on every PR (§6.2.4 layer 3): a named mint attempted against a disabled registry must revert. If that test ever goes green-by-passing rather than green-by-reverting, the barrier is gone"),
    ("li", "Registrar queue: listing decisions and appeals both inside published SLA; moderation error rate published per §9.1 rather than held internally"),
    ("li", "Shield opt-in ≥ 55%, the platform's highest, on the §7 low-P(win) premium argument"),
    ("li", "Divergence book ≥ 25% of family volume by Y2 — if D is not being traded, the thesis has not landed"),
    ("li", "Portrait secondary: ≥ 40% of Slip-leg portraits change hands within two legs of mint"),
    ("li", "Attestations earned per active wallet ≥ 3 per year; zero successful transfer attempts (soulbound holds)"),
    ("li", "Zero substantiated defamation complaints. This is a metric, and it is the one that closes the product if it moves"),

    ("h1", "12. Decision Log — founder sign-off, August 2026"),
    ("table", [
        ["Decision", "Ruling", "Consequence"],
        ["Persona names", "All five codex names UNCHANGED — Saint · White Rice · Megalomaniac · Narcissist · Prostitute", "No meme display mode. Three broadcast aliases: WHITE RICE → THE THERMOSTAT, THE MEGALOMANIAC → TOO BIG TO FAIL, THE PROSTITUTE → THE SELLOUT. Catchphrase layer added, flavour-only — §2.1"],
        ["Megalomaniac scope", "Sharpened to office-holders, boardrooms and the structurally entitled", "Codex line now names impunity, not just ambition — §2"],
        ["Prostitute broadcast name", "THE SELLOUT retained", "Default display for named subjects — §9.1"],
        ["Ship order", "FIVE FACES first, ahead of Zeitgeist", "Reverses the sheet's prior recommendation. See risk note below"],
        ["Named public figures", "IN at launch", "§9.1 controls become Phase 1 deliverables; counsel review moves to a launch gate"],
        ["ERC-1155 open transfer", "OUT at launch", "Ships non-transferable, opens Phase 5. The main exposure lever while named subjects are live"],
        ["Chain", "Arbitrum Nova (42170) to start + Arbitrum One (42161); HyperLiquid secondary", "Resolves Engine Room §13 item 05. Drives the §6.7 topology"],
        ["ρ⃗ / γ⃗ values", "Ship the §4.3 proposal", "Calibrate on live data before Phase 2. Proprietary, server-side"],
        ["Face floor / ceiling", "0.02 / 0.88 locked at canonical tier", "Changing it now requires founder sign-off like any PLATFORM constant"],
        ["Prostitute fee treatment", "Royalty share at 4.8%", "ERC-2981, best-effort, dormant until Phase 5 — §6.5"],
        ["Audit 1 — settlement parameters", "COMMIT-AND-FREEZE; zkML at Phase 4", "Values stay secret, commitment is public and immutable per position — §4.5"],
        ["Audit 2 — simplex projection", "EXACT algorithm (Wang & Carreira-Perpiñán)", "At D=5 exactness is free; invariant asserts exactness, not convergence — §4.1"],
        ["Audit 3 — Codex binding", "Bind to the NUMBER, type-enforced", "PersonaPrice will not compile without a CodexDefinition — §2"],
        ["Audit 4 — exit valve", "Request → cooldown → redeem against the bond", "Reuses the Shield unstake lifecycle wholesale; penalty decays across the leg — §5.1"],
        ["Audit 5 — operations", "Codex Registrar + DSA-shaped intake + PAUSE_GUARDIAN", "The guardian is a separate key and is NOT timelocked — §9.1"],
        ["Audit 6 — portraits", "Two-track: institutions on-chain, named individuals pseudonymous + crypto-shredded", "EDPB v2.0 (7 Jul 2026) disfavours even hashed personal data on-chain — §6.2.1"],
        ["Phase-4 gate", "Six workstreams + a passed destruction drill define \"live\"", "Signed off against a checklist, not a vibe — §6.2.2"],
        ["Retention failsafe", "THE LAPSE — keys born with a TTL, renewed per leg, self-destructing on silence", "Fails closed. Also self-erases if the platform is ever abandoned — §6.2.3"],
        ["Sequencing redundancy", "THE INTERLOCK — five barriers, four automated, layer 1 chain-enforced", "On-chain data can never be deleted, so the primary barrier is a REVERT — §6.2.4"],
    ]),
    ("h2", "12.1 Note carried forward"),
    ("li", "RISK NOTE ON THE SHIP ORDER — Five Faces first plus named public figures is the highest-exposure configuration in the family: the character-assigning product, on real people, before Zeitgeist has proven the Codex on subjects that cannot sue. Recorded as decided, not re-litigated. The §9.1 controls and closed transfer are the mitigations that make it shippable, and they are therefore not optional scope"),
    ("li", "Engine Room §13 item 05 IS NOW ANSWERED — the chain ruling above matches the Engine Room §13 (Nova 42170 gameplay + One 42161 vaults/$MADx) and adds HyperLiquid as a secondary venue. That doc still carries the contradiction and should be updated separately under its own governance rule; it is not edited from this sheet"),
]

# ── PERP 2 — ZEITGEIST ───────────────────────────────────────────────────────

ZEITGEIST = [
    ("brand", "MΛDHAT'S GAMBIT"),
    ("title", "ZEITGEIST"),
    ("sub", "Perpetual Trend Succession — the slate is reseeded every lunar year, the conviction never settles"),
    ("meta", "Product Sheet + Technical Development Scope  |  Maths from docs/maths/MAD_GAMBIT_MATHS_ENGINE.html  |  v0.1  |  August 2026"),

    ("h1", "1. Product Overview"),
    ("p", "Zeitgeist is a perpetual with a MUTABLE STATE SPACE. Each lunar year the top two-to-three media / social-media / influencer trends become the tradeable slate. Each trend is then scored on the five-persona axis — the personas are the lens, not the outcome set."),
    ("p", "The question is never \"will this trend happen\". It is: what KIND of thing is this trend? Is 2026's anti-AI authenticity revolt genuine virtue, or the most profitable Saint performance of the year?"),
    ("p", "And when the year turns, positions do not settle. They transmigrate into the new slate along a measured succession matrix. Your conviction outlives the trend that started it."),
    ("p", "Tagline: \"The slate changes. Your conviction doesn't.\""),
    ("p", "Core Loop: DETECT → NOMINATE → AUCTION SLOTS → SCORE ON FIVE FACES → CONVICT → ROLL LEGS → THE TURNING → TRANSMIGRATE → CONTINUE"),

    ("h1", "2. The 2026 Slate (researched — sources at §14)"),
    ("table", [
        ["Slot", "Trend", "The persona question"],
        ["I", "THE AUTHENTICITY REVOLT — anti-AI positioning as consumer strategy", "SAINT or PROSTITUTE?"],
        ["II", "SYNTHETIC INFLUENCE — virtual and faceless creators scaling anyway", "NARCISSIST or WHITE RICE?"],
        ["III", "THE COMMERCE FLOOR — social commerce and the creator middle class", "PROSTITUTE, unambiguously — the only live question is at what price"],
    ]),
    ("h2", "2.1 Slot I — THE AUTHENTICITY REVOLT"),
    ("li", "Only 26% of consumers prefer generative-AI creator content — down from 60% in 2023"),
    ("li", "Dove's pledge not to use AI-generated models won the Media Grand Prix at Cannes Lions 2025; Aerie's \"No AI-generated bodies or people. Ever.\" drew its most engaged Instagram response in a year"),
    ("li", "New York's synthetic-performer law takes effect June 2026, creating penalties for deceptive use of AI-generated performers in advertising"),
    ("li", "91% of consumers expect transparency about AI use in marketing; brands are deliberately reintroducing imperfection — unpolished audio, natural pacing — as a humanity signal"),
    ("li", "The bet: is this a permanent Saint reading, or does the permanent component resolve to Prostitute once anti-AI positioning is fully priced as a marketing tactic?"),
    ("h2", "2.2 Slot II — SYNTHETIC INFLUENCE"),
    ("li", "Virtual influencers compounding at 41.7% CAGR, moving from experimental niche to a primary pillar of brand strategy"),
    ("li", "AI influencers earned roughly $6B last year; the global influencer market has passed $250B"),
    ("li", "AI has produced a wave of faceless creators and fully automated accounts, expanding the measured size of the creator economy"),
    ("li", "The bet — and the reason this slot exists: Slot I and Slot II are growing SIMULTANEOUSLY. The contradiction is the trade. A market that can hold both is pricing something real about the year"),
    ("h2", "2.3 Slot III — THE COMMERCE FLOOR"),
    ("li", "TikTok Shop: $66B global GMV in 2025, projected $112.2B in 2026; US sales +108% YoY to $15.82B"),
    ("li", "1.8M active US merchant partners; $47.3B GMV across the first three quarters of 2026; creator earners +146% YoY with 16,000+ creators at six-figure sales"),
    ("li", "But the floor is the story: 48.7% of creators earn under $10K and 76% of TikTok posts get under 1,000 views. Mid-tier creators (100K–500K) hold 4–8% engagement against 1–2% for mega-creators"),
    ("li", "The bet: does the middle class consolidate, or does the floor fall out? Persona reading is fixed; the magnitude is not"),

    ("h1", "3. Canonical Constants (unchanged — gambit-game-math.ts#PLATFORM)"),
    CANONICAL_CONSTANTS,

    ("h1", "4. The Persona Lens"),
    MASK_CODEX,
    CODEX_NOTE,
    CODEX_NOTE_3,
    CODEX_NOTE_2,
    ("p", "Applied to trends rather than people, the Codex reads as cultural criticism rather than character assessment — which is exactly why Zeitgeist is the safest surface in the family (§10)."),

    ("h1", "5. THE TURNING — the core new maths"),
    ("p", "A perpetual whose outcome set changes cannot simply settle and reopen; that would be a series of annual markets wearing a perpetual's clothes. The Turning is the mechanism that makes a mutable state space mathematically coherent."),
    ("h2", "5.1 The Succession Matrix S"),
    ("p", "S[i][j] is the share of retiring trend i's conviction that inherits into new trend j. It is MEASURED, not decreed:"),
    ("li", "LINEAGE (measured) — heat-score.ts#computeHeatForPool already implements cross-source clustering: two headlines are \"the same story\" when they share ≥ 2 significant tokens. Run it between the retiring trend's corpus and each candidate's corpus to get an overlap score. The trend engine already exists; it was simply built for headline ranking"),
    ("li", "CROWD (voted) — quadratic: #votingPower (√stake, capped 240) aggregated by #quadraticMatch, so many small holders outweigh one whale"),
    ("li", "BLEND — S = w_m·L_measured + w_v·V_quadratic, then ROW-NORMALISED so Σ_j S[i][j] = 1. FOUNDER DECISION (Aug 2026): CROWD-LED, w_m = 0.3 / w_v = 0.7. The crowd's read of lineage outranks the measured corpus overlap"),
    ("li", "Why not w_v = 1.0. Measured lineage is retained at 0.3 as a manipulation floor: the Turning is the single highest-incentive moment in the product, and a purely voted succession lets whoever organises best redirect the entire inherited conviction pool into a trend they are positioned in. Quadratic voting (√stake, capped 240) makes that expensive but not impossible; the 0.3 corpus term makes it also have to be PLAUSIBLE. Vote decides where conviction goes; measurement keeps it inside the realm of trends that actually share a story"),
    ("p", "That normalisation is the whole invariant: CONVICTION IS CONSERVED ACROSS A TURNING. Nothing is destroyed at a reseed, nothing is minted from nothing, and no position is ever force-settled. Your stake reincarnates along measured lineage."),
    ("h2", "5.2 Cadence — the Turning rides the lunar year"),
    ("li", "Leg = 2 synodic months = 59.061 days"),
    ("li", "THE TURNING = 6 legs = 354.37 days = exactly one lunar year (12 × 29.530588853)"),
    ("li", "So the reseed drifts roughly 11 days earlier against the solar calendar each year. That is a feature: the slate turns on its own clock, not the ad industry's, and it is uncopyable without the 1979-12-08 epoch"),
    ("h2", "5.3 THE VINTAGE"),
    ("li", "Every position carries the year it entered. A 2026 vintage still live in 2031 has survived five Turnings"),
    ("li", "C(t) = C_max·(1 − e^(−αt)) compounds across the whole span — #calculateConviction — and #streakReward with VRS_TRIGGERS [5,8,13,21,34] pays the Fibonacci ladder on consecutive Turnings survived"),
    ("li", "Vintage is provenance, which is why it plugs directly into the Five Faces tradeable stack as a collectible attribute on the position and the portrait"),

    ("h1", "6. The Maths Array"),
    ("p", "Zeitgeist deliberately draws on a WIDE span of the canonical library rather than one primitive. Every entry earns its place."),
    ("table", [
        ["Function", "Role in Zeitgeist"],
        ["heat-score.ts#computeHeatForPool", "Trend detection AND the lineage measurement for S. Weights: crossSource .30 · engagementEst .25 · virality .15 · velocity .15 · satire .10 · authority .05"],
        ["mpp-math.ts#calculateConviction", "Trend adoption — saturating growth C(t) = C_max(1 − e^(−αt))"],
        ["#stochasticDecay", "Trend burnout — e^(−(α+½σ²)t + σW_t), geometric Brownian. A trend's life is the race between these two curves"],
        ["#calculateSoftmax(speeds, τ)", "Liquidity allocation across the slate — the first use that matches the function's own stated purpose"],
        ["#getAuctionPrice + SCANDAL_PACK_TIERS", "Slot auction at the Turning: candidates bid Dutch for the seats, $8.88 floor to $296 cap"],
        ["#calculateVictoryProbability / #mmrDelta (K=32)", "Candidate trends fight for slots; incumbents defend. mmrDelta is already asymmetric — a win pays K(1.1 − pWin), a loss is shielded by stage — so incumbency is mathematically advantaged"],
        ["#calculateTournamentScores → structuralStrain", "Trends wear out: 4–10% strain on a win, 11–22% on a loss, 0.6× reward cut above 50% wear. An over-traded trend degrades; a rested one recovers"],
        ["bayesian-conviction.ts#propagateTree (depth ≤ 64)", "The succession tree — 64 legs of lineage. Backward induction values a position by every future it could inherit into"],
        ["#voiEstimate", "Is opening a fourth slot this year worth the information it would buy?"],
        ["#quadraticMatch / #votingPower (cap 240)", "Community nominates next year's slate; whale-resistant by construction"],
        ["#calculateEigenTrustScore", "Weights nominators by whether their past nominations proved out"],
        ["#egarchLogVar (γ = −0.08)", "Backlash asymmetry — bad news kills a trend faster than good news builds it. Directly observable in the 60% → 26% collapse in AI-content preference"],
        ["#getLunarPhaseMultiplier / #getLunarIllumination", "Leg cadence, settlement modulation, and the Turning on the lunar year"],
        ["#calculateMppPrice / #calculateSlippageCushion", "Bonding curve and the flash-loan guard across the Turning window, when manipulation incentive peaks"],
    ]),

    ("h1", "7. Market Structure"),
    *MPP_PRICING,
    ("li", "Each slot is a five-face simplex on that trend, so Zeitgeist inherits the Five Faces decomposition where useful — a trend also has a permanent component and a phase"),
    ("li", "Slot count is 2 or 3, decided annually by #voiEstimate against the nomination pool — VOI-driven from LAUNCH per the Aug 2026 decision, not deferred to Phase 4. Three when the year is genuinely contested; two when one or two trends dominate and a third slot would buy no information"),
    ("li", "Position cap per slot: δ = π × Multiplier × √ConvictionStake — #calculateDeltaLimit"),
    ("li", "The Turning window is the highest-manipulation-incentive moment in the product; the slippage cushion tightens across it and slot-auction bids are commit-reveal"),

    ("h1", "8. Example markets"),
    ("li", "\"Is THE AUTHENTICITY REVOLT a permanent Saint, or a Prostitute wearing a halo?\" — the flagship 2026 market"),
    ("li", "\"Does SYNTHETIC INFLUENCE score White Rice or Narcissist as its permanent face?\" — a genuinely open read"),
    ("li", "\"Slot III magnitude: does the creator middle class consolidate or does the floor fall out?\""),
    ("li", "\"Which 2026 slot survives the 2027 Turning with the largest inherited conviction?\" — a direct bet on S"),
    ("li", "\"Will the 2027 slate contain a trend with no 2026 lineage at all?\" — a bet on discontinuity itself"),
    ("li", "VINTAGE INDEX — long the 2026 cohort against all later vintages"),

    ("h1", "9. Interlock with Five Faces"),
    ("li", "Zeitgeist vintages are provenance objects that the Five Faces portrait and attestation layers record"),
    ("li", "A trend that scores high-permanent on a face in Zeitgeist raises that face's prior in Five Faces"),
    ("li", "A face with high measured persistence in Five Faces raises its weight when scoring next year's slate"),
    ("li", "One supplies evidence, the other supplies legitimacy. They are a pair, not two products sharing a brand"),

    ("h1", "10. Compliance — and the compliance dividend"),
    ("p", "The subjects here are TRENDS, not people. \"Is the Authenticity Revolt a Saint or a Prostitute?\" is commentary on a market phenomenon, not a claim about any person. That gives Zeitgeist a near-zero defamation surface and makes it the safest thing in the family."),
    ("p", "FOUNDER DECISION (Aug 2026): Five Faces ships FIRST regardless, with named public figures in scope. Zeitgeist therefore no longer serves as the Codex's low-risk proving ground — it follows a product that will already have established the Codex on named people. The practical consequence for this sheet: Zeitgeist inherits a Codex whose public reception is already set, so its slate copy and persona scoring should be reviewed against whatever the Five Faces launch actually produces rather than written in advance of it."),
    ("li", "Codex renders at bet time, on-chain with criteria, same as Five Faces"),
    ("li", "Named individuals are never the subject of a slot. Where a trend is strongly associated with a person or brand, the market is on the TREND and the criteria must say so explicitly"),
    ("li", "Trend nominations are moderated against the same subject gate: no protected-class mapping, no minors, no real-world illegal outcome prediction"),
    ("li", "Sourcing transparency: every slot publishes the corpus and the measured figures behind it, and every figure carries its source (§13). A slate nobody can audit is a slate nobody should trade"),
    ("li", "Shield is loss mitigation only; 30-day minimum maturity on every leg; entertainment conviction and satire throughout"),

    ("h1", "11. Technical Development Scope"),
    ("h2", "11.1 Smart contracts"),
    ("li", "MADZeitgeistSlate.sol — slot registry, per-slot simplex, annual slate lifecycle"),
    ("li", "MADTurning.sol — the succession matrix, row-normalised transmigration, conviction-conservation invariant, vintage stamping"),
    ("li", "MADSlotAuction.sol — Dutch auction over slot seats, commit-reveal bids across the Turning window"),
    ("li", "Reuse: MADMarketFactory, MADStaking, MADShieldVault, RiskOracle, MADOptimisticOracle, and the Five Faces position/portrait/attestation contracts"),
    ("li", "Foundry fuzz + invariants: S rows sum to 1 (±dust) · total conviction conserved across a Turning · no position force-settled · vintage monotone · slot count ∈ {2,3} · auction cannot clear below floor"),
    ("h2", "11.2 Backend"),
    ("li", "NEW trend-slate.ts — slate lifecycle, nomination pool, slot auction, vintage ledger"),
    ("li", "NEW succession.ts — S construction from measured lineage + quadratic vote, row normalisation, transmigration execution"),
    ("li", "NEW trend-lifecycle.ts — adoption (#calculateConviction) against burnout (#stochasticDecay), with the EGARCH backlash term"),
    ("li", "heat-score.ts — reused as-is for detection and lineage; no changes needed, which is the point"),
    ("li", "market-classifier.ts — add type=\"zeitgeist\" with slot-aware titles and resolution copy"),
    ("li", "APIs: POST /api/v1/zeitgeist/{slate,nominate,auction,score,convict,roll,turning,succession,vintage}"),
    ("h2", "11.3 Frontend / app"),
    ("li", "THE ALMANAC — the hero instrument. Current slate with five-face scores, the live succession matrix as a flow ribbon, and every past slate with its lineage edges drawn forward through time"),
    ("li", "Turning countdown in legs and lunations, with the lunar-year drift shown honestly"),
    ("li", "Vintage badge on every position; vintage index chart"),
    ("li", "Slot auction room — Dutch clock, commit-reveal state, nomination pool with EigenTrust-weighted nominators"),
    ("li", "Per-slot corpus viewer: the actual headlines and figures behind a trend, with sources"),
    ("h2", "11.4 Phased build"),
    ("li", "Phase 1 — 2026 slate, five-face scoring, parimutuel markets, and #voiEstimate driving the 2-or-3 slot count from the start. Ship the Almanac and the slate"),
    ("li", "Phase 2 — MPP bonding, lunar legs, Shield, trend-lifecycle curves as readouts"),
    ("li", "Phase 3 — THE TURNING: succession matrix, transmigration, vintage ledger. This is the phase that makes it a perpetual"),
    ("li", "Phase 4 — open nominations, slot auction, EigenTrust weighting. Until this phase lands the slate longlist is curated (§13.1), which must be labelled as such in-product"),
    ("li", "Phase 5 — Five Faces interlock: shared tradeable stack, vintage as a portrait attribute, cross-product priors"),

    ("h1", "12. Success Metrics"),
    ("li", "Slate survives its first Turning with ≥ 70% of conviction transmigrated rather than withdrawn — the single metric that proves the mechanism"),
    ("li", "Zeitgeist volume ≥ 15% of platform by Y2"),
    ("li", "Average hold spans at least one Turning for ≥ 35% of positions"),
    ("li", "Nomination participation ≥ 25% of active wallets per Turning"),
    ("li", "Succession matrix agreement: measured lineage and quadratic vote agree on the dominant edge in ≥ 70% of rows. Persistent disagreement means w_m/w_v needs retuning"),
    ("li", "Slot auction clears above floor in every seat; no seat goes unbid"),
    ("li", "Zero defamation complaints — should be structurally trivial here, since the subjects are trends. If Zeitgeist ever generates one, the slate copy has drifted from commenting on a phenomenon to accusing a person, and that is the signal to pull the slot"),

    ("h1", "13. Decision Log — founder sign-off, August 2026"),
    ("table", [
        ["Decision", "Ruling", "Consequence"],
        ["Ship order", "FIVE FACES first", "Zeitgeist no longer the Codex's proving ground — §10"],
        ["Succession blend w_m / w_v", "CROWD-LED, 0.3 / 0.7", "Vote decides where conviction goes; the 0.3 corpus term keeps it plausible — §5.1"],
        ["Slot count policy", "VOI-driven 2-or-3 from LAUNCH", "Moved out of Phase 4 into Phase 1 — §7, §11.4"],
        ["Turning cadence", "Hard-coded to the lunar year", "354.367d, not governance-adjustable. An adjustable reseed date is an attack surface"],
        ["Persona axis", "All five codex names unchanged", "Shared with Five Faces; broadcast aliases THE THERMOSTAT, TOO BIG TO FAIL, THE SELLOUT — Five Faces §2.1"],
        ["Chain", "Arbitrum Nova (42170) + Arbitrum One (42161); HyperLiquid secondary", "Slate and vintage records follow the Five Faces §6.7 topology — canonical on One"],
        ["Comeback vintaging", "Comebacks ALLOWED, issued a NEW vintage", "Restoring the old vintage would let a holder buy provenance — see below"],
        ["Year-1 nomination curation", "Curated longlist (~8) with holder vote selecting the slots", "Centralised on the menu, decentralised on the pick"],
        ["Perspective audit", "All six rulings adopted — see Five Faces §12", "Zeitgeist inherits the Codex number-binding (§4), the PAUSE_GUARDIAN, and the Codex Registrar, who also owns the Year-1 longlist above. §6.2.1 does not bind here: trends are not persons"],
    ]),
    ("h2", "13.1 Notes on the two governance rulings"),
    ("li", "WHY NEW VINTAGES ON A COMEBACK — vintage certifies one thing: that you were actually there. Restoring a retired trend's original vintage would let someone acquire a dormant position cheaply, wait for the re-slate, and inherit provenance they never earned. A new vintage keeps the certificate honest; the comeback is still tradeable, it simply does not backdate"),
    ("li", "WHY A CURATED LONGLIST IN YEAR 1 — #calculateEigenTrustScore weights nominators by whether their past nominations proved out, so at the FIRST Turning every nominator carries identical zero-information weight. Open nomination at that moment is the single most manipulable event in the product's life: build a position, organise the vote, capture the slate. A vetted ~8-candidate menu bounds manipulation to trends that already cleared review, while the holder vote keeps slot selection genuinely open — and it composes with the crowd-led succession blend (§5.1)"),
    ("li", "LABELLING IS PART OF THE RULING — in-product copy reads plainly: \"Year 1 longlist curated by MAD Gambit; slot selection by holder vote. Open nominations from the 2027 Turning.\" A curated slate that presents itself as algorithmic is a credibility problem the first time somebody disagrees with it"),
    ("li", "SUNSET — open nominations with EigenTrust weighting land at Phase 4 (§11.4), by which point the trust graph has a Turning's worth of resolved nominations to score against"),

    ("h1", "14. Sources for the 2026 Slate"),
    ("li", "Influencer Marketing Factory — Creator Economy Report 2026: theinfluencermarketingfactory.com/creator-economy-report/"),
    ("li", "Digiday — \"After an oversaturation of AI-generated content, creators' authenticity and 'messiness' are in high demand\": digiday.com/media/"),
    ("li", "Playbella — 2026 Global Report on Synthetic Influence: playbella.org/blog/2026-ai-influencer-landscape-report"),
    ("li", "eMarketer — FAQ on social commerce: how creators and platforms power shopping in 2026: emarketer.com"),
    ("li", "TikTok Shop Statistics 2026 (GMV, sellers, category benchmarks): branvas.com/blogs/news/tiktok-shop-statistics"),
    ("li", "Sprout Social — Influencer Marketing Trends for 2026: sproutsocial.com/insights/influencer-marketing-trends/"),
    ("li", "CreatorIQ — Influencer Marketing Trends 2026: creatoriq.com/blog/influencer-marketing-trends-2026"),
    ("p", "Every figure quoted in §2 is traceable to the list above. The slate is rebuilt from fresh sources at each Turning, and the corpus ships with the slot."),
]

SHEETS = {
    "FIVE_FACES_Product_Sheet_Technical_Spec": {
        "blocks": FIVE_FACES,
        "title": "MAD Gambit — Five Faces: Perpetual Persona Decomposition",
        "header": "MAD Gambit — Five Faces: Perpetual Persona Decomposition  |  Product Sheet & Technical Spec  |  Canonical Maths Integrated",
    },
    "ZEITGEIST_Product_Sheet_Technical_Spec": {
        "blocks": ZEITGEIST,
        "title": "MAD Gambit — Zeitgeist: Perpetual Trend Succession",
        "header": "MAD Gambit — Zeitgeist: Perpetual Trend Succession  |  Product Sheet & Technical Spec  |  Canonical Maths Integrated",
    },
}

# ── OOXML emitters ───────────────────────────────────────────────────────────


def esc(t):
    return escape(t, {'"': "&quot;", "'": "&apos;"})


def run(text, *, bold=False, italic=False, color=None, size=18):
    rpr = FONT
    if bold:
        rpr += "<w:b/><w:bCs/>"
    if italic:
        rpr += "<w:i/><w:iCs/>"
    if color:
        rpr += f'<w:color w:val="{color}"/>'
    rpr += f'<w:sz w:val="{size}"/><w:szCs w:val="{size}"/>'
    return f'<w:r><w:rPr>{rpr}</w:rPr><w:t xml:space="preserve">{esc(text)}</w:t></w:r>'


def para(text, *, ppr="", **kw):
    return f"<w:p><w:pPr>{ppr}</w:pPr>{run(text, **kw)}</w:p>"


def table(rows):
    n = len(rows[0])
    width = 10800 // n
    grid = "".join(f'<w:gridCol w:w="{width}"/>' for _ in range(n))
    out = [
        '<w:tbl><w:tblPr><w:tblW w:type="dxa" w:w="10800"/><w:tblBorders>'
        '<w:top w:val="single" w:color="auto" w:sz="4"/><w:left w:val="single" w:color="auto" w:sz="4"/>'
        '<w:bottom w:val="single" w:color="auto" w:sz="4"/><w:right w:val="single" w:color="auto" w:sz="4"/>'
        '<w:insideH w:val="single" w:color="auto" w:sz="4"/><w:insideV w:val="single" w:color="auto" w:sz="4"/>'
        f"</w:tblBorders></w:tblPr><w:tblGrid>{grid}</w:tblGrid>"
    ]
    for r, cells in enumerate(rows):
        head = r == 0
        out.append("<w:tr>")
        for cell in cells:
            shd = '<w:shd w:fill="1a1a2e" w:val="clear"/>' if head else ""
            out.append(
                f'<w:tc><w:tcPr><w:tcW w:type="dxa" w:w="{width}"/><w:tcBorders>'
                '<w:top w:val="single" w:color="1a1a2e" w:sz="1"/><w:left w:val="single" w:color="1a1a2e" w:sz="1"/>'
                '<w:bottom w:val="single" w:color="1a1a2e" w:sz="1"/><w:right w:val="single" w:color="1a1a2e" w:sz="1"/>'
                f"</w:tcBorders>{shd}"
                '<w:tcMar><w:top w:type="dxa" w:w="50"/><w:left w:type="dxa" w:w="80"/>'
                '<w:bottom w:type="dxa" w:w="50"/><w:right w:type="dxa" w:w="80"/></w:tcMar></w:tcPr>'
                f'<w:p>{run(cell, bold=head, color="FFFFFF" if head else None, size=16)}</w:p></w:tc>'
            )
        out.append("</w:tr>")
    out.append("</w:tbl>")
    # a table must be followed by a paragraph, or two abutting tables merge
    out.append('<w:p><w:pPr><w:spacing w:after="60"/></w:pPr></w:p>')
    return "".join(out)


STYLES = {
    "brand": dict(ppr='<w:spacing w:after="60"/><w:jc w:val="center"/>', bold=True, color="1a1a2e", size=32),
    "title": dict(ppr='<w:spacing w:after="160"/><w:jc w:val="center"/>', bold=True, color="9B59B6", size=36),
    "sub": dict(ppr='<w:spacing w:after="60"/><w:jc w:val="center"/>', italic=True, size=18),
    "meta": dict(ppr='<w:spacing w:after="240"/><w:jc w:val="center"/>', color="666666", size=16),
    "h1": dict(ppr='<w:pStyle w:val="Heading1"/><w:spacing w:after="120" w:before="240"/>', bold=True, color="1a1a2e", size=26),
    "h2": dict(ppr='<w:pStyle w:val="Heading2"/><w:spacing w:after="80" w:before="180"/>', bold=True, color="2D1B4E", size=22),
    "p": dict(ppr='<w:spacing w:after="100"/>', size=18),
    "li": dict(ppr='<w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr><w:spacing w:after="40"/>', size=18),
}


def build_body(blocks):
    out = []
    for kind, val in blocks:
        if kind == "table":
            out.append(table(val))
        elif kind in STYLES:
            out.append(para(val, **STYLES[kind]))
        else:
            raise ValueError(f"unknown block kind: {kind}")
    return "".join(out)


def build_docx(blocks, dest, doc_title, header_text):
    src = zipfile.ZipFile(TEMPLATE)
    doc = src.read("word/document.xml").decode("utf-8")
    prefix = doc[: doc.index("<w:body>") + len("<w:body>")]
    sectpr = doc[doc.index("<w:sectPr>"):]
    new_doc = prefix + build_body(blocks) + sectpr

    hdr = src.read("word/header1.xml").decode("utf-8")
    hdr = re.sub(r'(<w:t xml:space="preserve">)(.*?)(</w:t>)',
                 lambda m: m.group(1) + esc(header_text) + m.group(3), hdr, count=1)

    core = src.read("docProps/core.xml").decode("utf-8")
    core = re.sub(r"<dc:title>.*?</dc:title>", f"<dc:title>{esc(doc_title)}</dc:title>", core)

    os.makedirs(os.path.dirname(dest) or ".", exist_ok=True)
    with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED) as out:
        for item in src.infolist():
            if item.filename == "word/document.xml":
                out.writestr(item, new_doc)
            elif item.filename == "word/header1.xml":
                out.writestr(item, hdr)
            elif item.filename == "docProps/core.xml":
                out.writestr(item, core)
            else:
                out.writestr(item, src.read(item.filename))
    src.close()


def build_md(blocks, dest):
    lines = []
    for kind, val in blocks:
        if kind == "brand":
            continue
        if kind == "title":
            lines += [f"# MΛDHAT'S GAMBIT — {val}", ""]
        elif kind == "sub":
            lines += [f"*{val}*", ""]
        elif kind == "meta":
            lines += [f"`{val}`", "", "---", ""]
        elif kind == "h1":
            lines += [f"## {val}", ""]
        elif kind == "h2":
            lines += [f"### {val}", ""]
        elif kind == "p":
            lines += [val, ""]
        elif kind == "li":
            lines.append(f"- {val}")
        elif kind == "table":
            if lines and lines[-1].startswith("- "):
                lines.append("")
            head, *body = val
            lines.append("| " + " | ".join(head) + " |")
            lines.append("|" + "|".join(["---"] * len(head)) + "|")
            for row in body:
                lines.append("| " + " | ".join(c.replace("|", "\\|") for c in row) + " |")
            lines.append("")
    out, prev_li = [], False
    for ln in lines:
        if prev_li and not ln.startswith("- ") and ln != "":
            out.append("")
        out.append(ln)
        prev_li = ln.startswith("- ")
    with open(dest, "w") as f:
        f.write("\n".join(out).rstrip() + "\n")


if __name__ == "__main__":
    outdir = sys.argv[1] if len(sys.argv) > 1 else os.path.join(REPO, "docs")
    for stem, sheet in SHEETS.items():
        docx_path = os.path.join(outdir, stem + ".docx")
        md_path = os.path.join(outdir, stem.replace("_Technical_Spec", "") + ".md")
        build_docx(sheet["blocks"], docx_path, sheet["title"], sheet["header"])
        build_md(sheet["blocks"], md_path)
        print(f"wrote {docx_path} ({os.path.getsize(docx_path)} bytes)")
        print(f"wrote {md_path} ({os.path.getsize(md_path)} bytes)")
