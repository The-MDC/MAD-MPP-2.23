"use client";

/**
 * MAD Gambit — Abbreviated Whitepaper / Master Product Sheet
 * ------------------------------------------------------------------
 * Full-scope, single-view product sheet sourced from the canonical docs
 * (numbers locked): fee 1.88% · community 28.8% of net · creator 28.8% / 40% at 25K+ followers / 60% VIP or Triple 8 ·
 * $MADx total supply 888.8M · sale supply 224.6M · seed $1.48M @ $12M pre.
 *
 * 2026-08-19 — reconciled against the published data room per Boardy's
 * consolidated brief. See the retired CANONICAL_NUMBERS_2026-08-19.md (git history; the numbers are in docs/maths/MAD_GAMBIT_MATHS_ENGINE.html).
 *   · Y3 headline $154.5M → $139.6M base case ($177.7M is bull only).
 *   · 2026-11-18 — the projections are replaced by the benchmark-based model (verify/lib/revenue-model.ts; MASTER, "Benchmark-based
 *     projection"): a modelled range from Pew and The Block market data, Years 1 to 4, not a forecast.
 *   · Retention and Monte Carlo solvency relabelled as target / modelled —
 *     they were stated as achieved fact and are not evidenced.
 * Every claim here must trace to docs/boardy/FEATURE_TRACEABILITY_MATRIX.md.
 * Self-styled (INK tokens) for consistency across themes.
 */
import React from "react";
import { X, ExternalLink } from "lucide-react";
import { INK } from "@/lib/gambit-design-tokens";

const SECTIONS: { h: string; body: React.ReactNode }[] = [
  { h: "01 · The Problem", body: "Prediction markets are truth machines (Polymarket/Kalshi) or liquidity machines (DraftKings/Stake) — none are entertainment-native or creator-owned. Culture moves faster than either can price." },
  { h: "02 · The Product — Conviction · Prediction · Affliction", body: "Creator-made scandal/culture markets with satirical NFT cards and a loss-mitigation shield. Positioned as a family of specialised perpetuals — Z-Liar, Gossip-Cop, Perpetual Epiphanies, Progression/Saga — not a binary prediction market. Retention target 70% D30; not yet measured." },
  { h: "03 · Card Economy", body: "992-card canonical deck, 7 rarities (Common→Mythic). Scandal Packs mint on an 8-tier Dutch-auction bonding curve — $8.88 floor → $95 (gradual) → $296 conviction cap. Evolution burns are the primary deflationary sink." },
  { h: "04 · MAD Shield", body: "Opt-in loss recovery: a 2–4% premium returns 28.8% of losses at standard tier, scaling to 40% by premium tier (60% VIP, gated). Funded from the fee allocation plus yield on pooled float. GARCH(1,1)-priced. Solvency is modelled, not audited — assumptions and Monte Carlo parameters are in the data room. Not insurance." },
  { h: "05 · Tokenomics & Markets", body: "$MADx — total supply 888.8M; sale supply 224.6M, minted on purchase. Platform fee 1.88%. On creator-made markets the creator takes 28.8% to 40% of the fee by ladder rung (0.541–0.752% of volume) and the platform keeps the rest; platform-made markets are 100% platform. Of the platform's net share, 28.8% goes to the community pool and DAO treasury for rewards, marketing and grants — alongside operations, the MAD Shield pool, token burn and reserve. Markets priced by DL-LMSR (volume-scaled bonding curve); Market Factory lets creators launch markets on-chain." },
  { h: "06 · Chain", body: "Arbitrum Nova (launch / gameplay, chain 42170) · Arbitrum One (liquidity, MAD Shield vaults, $MADx) · Ethereum L1 governance anchor · Base L2 Phase 3 · HyperEVM for AI-agent settlement. Foundry-built, SIWE auth." },
  { h: "07 · Projections (modelled)", body: "Modelled range, not a forecast, built from Pew Research Center and The Block volumes for Kalshi and Polymarket, the platform fee waterfall and its risk maths. Base case gross fees: $0.46M, $2.32M, $7.12M and $16.5M in Years 1 to 4 (2027 to 2030), on about $24M, $123M, $379M and $876M staked; range in Year 4 $1.8M to $100.7M. Only transaction fees are modelled. The earlier $139.6M and $154.5M Year 3 figures depended on streams not yet built and on a volume about ten times this path. No revenue, users or retention to date; 15,000 pre-registered is a waitlist." },
  { h: "08 · The Ask — an infrastructure tranche and a seed", body: "(1) Infrastructure $25K–$35K ($50K ideal): 3–6 months of build infrastructure, frontier-model usage, and a development machine. (2) Seed $1.48M @ $12M pre — SAFE or equity, 10% token allocation. A first close of $250K–$300K is released against pilot milestones: product, testing, security, ecosystem, and an accountable technical partner. Use: 35% contracts & audits · 25% creator acquisition · 20% liquidity · 15% team · 5% legal. Seeking operator investors and studios, not passive capital." },
];

export default function WhitepaperSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto py-8 px-4"
      style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(3px)" }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="MAD Gambit master product sheet"
    >
      <div
        className="w-full max-w-2xl rounded-2xl p-6 space-y-4"
        style={{ background: INK.bgDeep, border: `1px solid ${INK.borderGold}` }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3" style={{ borderBottom: `1px solid ${INK.border}` }}>
          <div>
            <div className="font-black tracking-wide text-base" style={{ color: INK.gold, fontFamily: "Georgia, serif" }}>MΛĐ GAMBIT</div>
            <div className="font-mono text-[10px] uppercase tracking-widest" style={{ color: INK.muted }}>Abbreviated Whitepaper · Master Product Sheet</div>
          </div>
          <button onClick={onClose} aria-label="Close" style={{ color: INK.muted }}><X className="w-5 h-5" /></button>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          {SECTIONS.map((s) => (
            <div key={s.h} className="rounded-xl p-3" style={{ background: INK.bgCard, border: `1px solid ${INK.border}` }}>
              <div className="font-mono text-[10px] uppercase tracking-widest mb-1" style={{ color: INK.gold }}>{s.h}</div>
              <p className="text-[11px] leading-relaxed" style={{ color: INK.white }}>{s.body}</p>
            </div>
          ))}
        </div>

        <a
          href="/pitch/index.html"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 rounded-xl py-2.5 font-bold text-sm transition-all"
          style={{ background: INK.gold, color: "#05070c" }}
        >
          Open Full Data Room <ExternalLink className="w-4 h-4" />
        </a>
        <p className="font-mono text-[9px] text-center" style={{ color: INK.muted }}>
          Informational only — not an offer or solicitation. © 2026 MAD Gambit LLC (New Mexico).
        </p>
      </div>
    </div>
  );
}
