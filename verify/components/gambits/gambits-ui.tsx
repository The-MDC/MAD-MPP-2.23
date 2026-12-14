"use client";

/**
 * GamBits on screen: the profile counter, the wallet page, the swap tab and the presence heartbeat.
 * Every number comes from the server (/api/v1/gambits/*); the browser never claims an amount.
 */
import React, { useCallback, useEffect, useState } from "react";
import { GOLD, LINE, MUTED, ROSSA, SectionTitle } from "@/components/om-ui";

const MONO = "ui-monospace, 'JetBrains Mono', monospace";
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export interface WalletLine {
  id: number;
  entryUid: string;
  kind: string;
  rule: string | null;
  ref: string | null;
  amount: number;
  createdAt: string;
  settlesAt: string | null;
  chainHash: string;
}

export interface WalletResponse {
  success: boolean;
  error?: string;
  wallet?: { balance: number; pending: number; settled: number; usdValue: number; journal: WalletLine[] };
  tier?: string;
  switches?: { earning: boolean; swaps: boolean; purchases: boolean; madxUsdPrice: number | null; madxPriceSetAt: string | null };
  purchasesThisMonth?: { count: number; usd: number };
  published?: {
    rate: { gamBitsPerUsd: number; note: string };
    dailyActivityCap: number;
    swap: { min: number; step: number };
    purchases: { maxPerMonth: number; maxUsdPerMonth: number; creditedPercent: number };
    disclaimer: { version: string; hash: string; text: string };
    rules: Array<{ id: string; label: string; source: string; amount: number | null; perDay: number | null; once: boolean; wired: boolean }>;
  };
}

async function postJson(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok && json.success !== false, status: res.status, json };
}

function useWallet() {
  const [data, setData] = useState<WalletResponse | null>(null);
  const [status, setStatus] = useState<number | null>(null);
  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/gambits/wallet", { cache: "no-store" });
      setStatus(res.status);
      setData((await res.json().catch(() => null)) as WalletResponse | null);
    } catch {
      setStatus(0);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { data, status, reload: load };
}

const box: React.CSSProperties = { padding: 14, borderRadius: 14, background: "#0b0c11", border: `1px solid ${LINE}` };

/** The per-profile GamBits counter, for the profile page. */
export function ProfileGamBits() {
  const { data, status } = useWallet();
  const [bounty, setBounty] = useState<{ optedIn: boolean; hallOfFame: boolean } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/v1/bounty/profile", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setBounty(j?.profile ? { optedIn: !!j.profile.optedIn, hallOfFame: !!j.profile.hallOfFame } : null))
      .catch(() => setBounty(null));
  }, []);
  const toggle = async (optedIn: boolean) => {
    const r = await postJson("/api/v1/bounty/profile", { optedIn });
    if (r.ok) {
      const p = (r.json.profile ?? {}) as { optedIn?: boolean; hallOfFame?: boolean };
      setBounty({ optedIn: !!p.optedIn, hallOfFame: !!p.hallOfFame });
      setMsg(optedIn ? "You're in the bug bounty. Rewards are GamBits." : "You've left the bug bounty.");
    } else setMsg(String(r.json.error ?? "Could not update."));
  };
  const w = data?.wallet;
  return (
    <section className="mg-tile" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }} aria-label="GamBits wallet">
      <SectionTitle right={<a href="/gambits" style={{ color: GOLD, fontSize: 12, fontWeight: 900, textDecoration: "none" }}>Open ›</a>}>GamBits</SectionTitle>
      {status === 401 ? (
        <div style={{ fontSize: 13, color: MUTED }}>Sign in to see your GamBits.</div>
      ) : w ? (
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "baseline" }}>
          <span className="mg-gold-text" style={{ fontFamily: MONO, fontSize: 30, fontWeight: 900 }} aria-label="GamBits balance">{fmt(w.balance)}</span>
          <span style={{ fontSize: 12, color: MUTED }}>
            {fmt(w.settled)} settled · {fmt(w.pending)} settling · worth {usd(w.usdValue)} of $MADx
          </span>
        </div>
      ) : (
        <div style={{ fontSize: 13, color: MUTED }}>{data?.error ?? "Loading…"}</div>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <a className="mg-btn-ghost" href="/pinball" style={{ fontSize: 12.5 }}>Earn: play pinball ›</a>
        <a className="mg-btn-ghost" href="/market-plus" style={{ fontSize: 12.5 }}>Market+ ›</a>
        <a className="mg-btn-ghost" href="/market-plus/p2p" style={{ fontSize: 12.5 }}>P2P challenges ›</a>
        <a className="mg-btn-ghost" href="/bounty" style={{ fontSize: 12.5 }}>Bug bounty ›</a>
      </div>
      {bounty ? (
        <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, fontSize: 13 }}>
          <span>Bug bounty: {bounty.optedIn ? "opted in" : "not opted in"}</span>
          <input type="checkbox" checked={bounty.optedIn} onChange={(e) => void toggle(e.target.checked)} aria-label="Opt in to the bug bounty" />
        </label>
      ) : null}
      {msg ? <div role="status" style={{ fontSize: 12, color: GOLD }}>{msg}</div> : null}
    </section>
  );
}

/** The swap tab: settled GamBits to $MADx at $10 per 100,000. */
export function GamBitsSwapPanel() {
  const { data, status, reload } = useWallet();
  const [amount, setAmount] = useState(100_000);
  const [msg, setMsg] = useState<string | null>(null);
  const price = data?.switches?.madxUsdPrice ?? null;
  const dollars = amount / 10_000;
  const madx = price ? Math.floor((dollars / price) * 1e6) / 1e6 : null;
  const swap = async () => {
    setMsg(null);
    const r = await postJson("/api/v1/gambits/swap", { gamBits: amount });
    if (r.ok) {
      setMsg(`Swapped ${fmt(amount)} GamBits for ${r.json.madx} $MADx.`);
      void reload();
    } else if (r.json.error === "reauth-required") setMsg(String(r.json.message));
    else setMsg(`Not swapped: ${String(r.json.error ?? "error")}.`);
  };
  return (
    <section className="mg-tile" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ fontSize: 12.5, color: "#d6cfbf", lineHeight: 1.5 }}>
        100,000 GamBits swap for <strong>$10 worth of $MADx</strong>. Only settled GamBits swap (credits settle after 7 days). The GamBits
        return to the reserve; the $MADx is credited to your beta wallet. No fee.
      </div>
      {status === 401 ? <div style={{ fontSize: 13, color: MUTED }}>Sign in to swap.</div> : null}
      <div style={box}>
        <div style={{ fontSize: 10, fontWeight: 900, letterSpacing: 1.2, textTransform: "uppercase", color: MUTED }}>GamBits (settled: {fmt(data?.wallet?.settled ?? 0)})</div>
        <input
          type="number"
          min={100_000}
          step={10_000}
          value={amount}
          onChange={(e) => setAmount(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
          aria-label="GamBits to swap"
          style={{ width: "100%", background: "transparent", border: "none", outline: "none", color: "#fff", fontFamily: MONO, fontSize: 24, fontWeight: 800 }}
        />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr auto", rowGap: 6, fontSize: 12, color: MUTED }}>
        <span>Value</span>
        <span style={{ color: "#fff", fontFamily: MONO }}>{usd(dollars)}</span>
        <span>$MADx price (admin-set)</span>
        <span style={{ color: "#fff", fontFamily: MONO }}>{price ? usd(price) : "not set"}</span>
        <span>You receive</span>
        <span className="mg-gold-text" style={{ fontFamily: MONO, fontWeight: 900 }}>{madx !== null ? `${madx} $MADx` : "—"}</span>
      </div>
      <button type="button" className="mg-btn-gold" disabled={!data?.switches?.swaps || amount < 100_000 || amount % 10_000 !== 0} onClick={() => void swap()} style={{ width: "100%", minHeight: 52 }}>
        {data?.switches?.swaps ? "Swap GamBits for $MADx" : "Swaps are switched off"}
      </button>
      {msg ? <div role="status" style={{ fontSize: 12.5, color: GOLD }}>{msg}</div> : null}
      <a href="/gambits" style={{ fontSize: 12, color: GOLD, textAlign: "center" }}>Your GamBits, earn rules and history ›</a>
    </section>
  );
}

/** The whole wallet: balance, history (each entry traceable), the earn map, purchases, referral. */
export function GamBitsWallet() {
  const { data, status, reload } = useWallet();
  const [usdIn, setUsdIn] = useState(10);
  const [accepted, setAccepted] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [referrer, setReferrer] = useState("");
  const pub = data?.published;
  const buy = async () => {
    setMsg(null);
    if (!pub) return;
    const r = await postJson("/api/v1/gambits/purchases", { usd: usdIn, disclaimer: { version: pub.disclaimer.version, hash: pub.disclaimer.hash } });
    if (r.ok) setMsg(`Purchase opened: $${usdIn} credits ${fmt(Number(r.json.creditedGamBits))} GamBits once payment confirms.`);
    else if (r.json.error === "reauth-required") setMsg(String(r.json.message));
    else setMsg(`Not opened: ${String(r.json.error ?? "error")}.`);
    void reload();
  };
  const claim = async () => {
    const r = await postJson("/api/v1/gambits/referral", { referrer: referrer.trim() });
    setMsg(r.ok ? "Referral recorded. Your friend is paid once you've played an hour." : `Not recorded: ${String(r.json.result ?? r.json.error)}.`);
  };
  if (status === 401) return <div className="mg-tile" style={{ padding: 16 }}>Sign in with your wallet to see your GamBits.</div>;
  const w = data?.wallet;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <section className="mg-tile" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ fontSize: 10, fontWeight: 900, letterSpacing: 1.4, textTransform: "uppercase", color: MUTED }}>Your GamBits · tier {data?.tier ?? "—"}</div>
        <div className="mg-gold-text" style={{ fontFamily: MONO, fontSize: 40, fontWeight: 900 }}>{w ? fmt(w.balance) : "…"}</div>
        <div style={{ fontSize: 12.5, color: MUTED }}>
          {w ? `${fmt(w.settled)} settled · ${fmt(w.pending)} settling · worth ${usd(w.usdValue)} of $MADx` : data?.error ?? ""}
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <span className="mg-chip" style={{ color: data?.switches?.earning ? GOLD : ROSSA }}>Earning {data?.switches?.earning ? "on" : "off"}</span>
          <span className="mg-chip" style={{ color: data?.switches?.swaps ? GOLD : ROSSA }}>Swaps {data?.switches?.swaps ? "on" : "off"}</span>
          <span className="mg-chip" style={{ color: data?.switches?.purchases ? GOLD : ROSSA }}>Buying {data?.switches?.purchases ? "on for your tier" : "off"}</span>
        </div>
      </section>

      <GamBitsSwapPanel />

      <section className="mg-tile" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
        <SectionTitle>How to earn</SectionTitle>
        <div style={{ fontSize: 12, color: MUTED }}>
          Only what the server sees counts. Daily cap across all activity: {fmt(pub?.dailyActivityCap ?? 0)} GamBits. No streak to lose, no paid boosts.
        </div>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>
          {(pub?.rules ?? []).map((r) => (
            <li key={r.id} style={{ ...box, padding: 10, display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12.5, opacity: r.wired ? 1 : 0.6 }}>
              <span>
                {r.label}
                {r.wired ? "" : " (coming)"}
              </span>
              <span style={{ fontFamily: MONO, color: GOLD, whiteSpace: "nowrap" }}>
                {r.amount === null ? "by score" : fmt(r.amount)}
                {r.once ? " once" : r.perDay ? ` · ${r.perDay}/day` : ""}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mg-tile" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
        <SectionTitle>Buy GamBits</SectionTitle>
        <div style={{ fontSize: 12.5, color: "#d6cfbf", lineHeight: 1.5 }}>
          {pub?.disclaimer.text ?? ""}
        </div>
        <div style={{ fontSize: 12, color: MUTED }}>
          This month: {data?.purchasesThisMonth?.count ?? 0} of {pub?.purchases.maxPerMonth ?? 3} purchases, ${data?.purchasesThisMonth?.usd ?? 0} of ${pub?.purchases.maxUsdPerMonth ?? 500}.
        </div>
        <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
          Amount (USD)
          <input type="number" min={5} max={500} step={1} value={usdIn} onChange={(e) => setUsdIn(Math.floor(Number(e.target.value) || 0))} style={{ width: 90, background: "#1a1c25", color: "#fff", border: `1px solid ${LINE}`, borderRadius: 8, padding: 6 }} />
          <span style={{ color: MUTED }}>credits {fmt((usdIn * 10_000) / 2)} GamBits (50% of {fmt(usdIn * 10_000)})</span>
        </label>
        <label style={{ display: "flex", gap: 8, fontSize: 12.5, alignItems: "flex-start" }}>
          <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
          <span>I accept that purchased GamBits are credited at 50% of what earning the same value gives, and the limits above (version {pub?.disclaimer.version}).</span>
        </label>
        <button type="button" className="mg-btn-gold" disabled={!accepted || !data?.switches?.purchases} onClick={() => void buy()} style={{ minHeight: 48 }}>
          {data?.switches?.purchases ? "Buy GamBits" : "Buying is off for your tier"}
        </button>
      </section>

      <section className="mg-tile" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
        <SectionTitle>Referred by a friend?</SectionTitle>
        <div style={{ fontSize: 12, color: MUTED }}>Within 24 hours of first signing in, name their wallet. They get a fixed bonus once you&apos;ve been active an hour; you lose nothing.</div>
        <div style={{ display: "flex", gap: 8 }}>
          <input value={referrer} onChange={(e) => setReferrer(e.target.value)} placeholder="0x…" aria-label="Referrer wallet" style={{ flex: 1, background: "#1a1c25", color: "#fff", border: `1px solid ${LINE}`, borderRadius: 8, padding: 8, fontFamily: MONO }} />
          <button type="button" className="mg-btn-ghost" onClick={() => void claim()}>Save</button>
        </div>
      </section>

      {msg ? <div role="status" style={{ fontSize: 13, color: GOLD }}>{msg}</div> : null}

      <section className="mg-tile" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
        <SectionTitle>History</SectionTitle>
        <div style={{ fontSize: 11.5, color: MUTED }}>Every line is a journal entry from the reserve vault or back to it, with its entry id and chain hash, so any balance can be traced.</div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ color: MUTED, textAlign: "left" }}>
                <th>When</th>
                <th>What</th>
                <th style={{ textAlign: "right" }}>GamBits</th>
                <th>Settles</th>
                <th>Entry · hash</th>
              </tr>
            </thead>
            <tbody>
              {(w?.journal ?? []).map((l) => (
                <tr key={l.id} style={{ borderTop: `1px solid ${LINE}` }}>
                  <td>{new Date(l.createdAt).toLocaleString()}</td>
                  <td>{l.rule ?? l.kind}</td>
                  <td style={{ textAlign: "right", fontFamily: MONO, color: l.amount >= 0 ? GOLD : ROSSA }}>{l.amount >= 0 ? "+" : ""}{fmt(l.amount)}</td>
                  <td>{l.settlesAt ? new Date(l.settlesAt).toLocaleDateString() : "—"}</td>
                  <td style={{ fontFamily: MONO, color: MUTED }} title={`${l.entryUid} · ${l.chainHash}`}>
                    #{l.id} · {l.chainHash.slice(0, 10)}…
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/** One heartbeat a minute while the tab is visible and focused. The server times them; 401 (signed out) is fine. */
export function PresenceHeartbeat() {
  useEffect(() => {
    let stopped = false;
    const beat = () => {
      if (stopped || document.visibilityState !== "visible" || !document.hasFocus()) return;
      fetch("/api/v1/gambits/presence", { method: "POST" }).catch(() => {});
    };
    const id = window.setInterval(beat, 60_000);
    return () => {
      stopped = true;
      window.clearInterval(id);
    };
  }, []);
  return null;
}
