"use client";

/**
 * Admin console for the GamBits economy: the switches (earning, purchases globally and per tier, swaps, the $MADx
 * price, the daily budget), the reserve vault (master only), purchase confirmation, bug bounty triage and rewards,
 * and P2P settlement. Everything here calls /api/admin/*, each behind its own permission.
 */
import React, { useCallback, useEffect, useState } from "react";

const MONO = "ui-monospace, 'JetBrains Mono', monospace";
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const TIERS = [
  ["user", "User"],
  ["minor", "Minor Creator"],
  ["cr8tr", "CR8TR"],
  ["vip", "VIP"],
  ["creatorVip", "Creator VIP"],
] as const;
const card: React.CSSProperties = { border: "1px solid rgba(214,157,65,.25)", borderRadius: 14, padding: 14, display: "grid", gap: 10, background: "#0b0c11" };
const field: React.CSSProperties = { background: "#1a1c25", color: "#fff", border: "1px solid rgba(214,157,65,.25)", borderRadius: 8, padding: 8 };

interface Settings {
  earningEnabled: boolean;
  purchasesEnabled: boolean;
  purchaseTiers: string[];
  swapsEnabled: boolean;
  madxUsdPrice: number | null;
  madxPriceSetAt: string | null;
  dailyBudget: number;
  updatedBy: string | null;
}
interface Vault {
  funded: boolean;
  vaultBalance: number;
  walletsTotal: number;
  wallets: number;
  conserved: boolean;
  entries: number;
  chainBreakAt: number | null;
  recent: Array<{ id: number; kind: string; rule: string | null; amount: number; debit: string; credit: string; createdAt: string; memo: string | null }>;
}
interface BountyRow {
  id: string;
  reporter: string;
  title: string;
  component: string;
  severity: string;
  severityFinal: string | null;
  status: string;
  description: string;
  steps: string | null;
  impact: string | null;
  attachments: string[];
  rewardGamBits: number;
}

async function api(url: string, body?: unknown) {
  const res = await fetch(url, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok && json.success !== false, json };
}

export default function AdminGamBits({ canVault }: { canVault: boolean }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [vault, setVault] = useState<Vault | { status: string } | null>(null);
  const [queue, setQueue] = useState<BountyRow[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [price, setPrice] = useState("");
  const [budget, setBudget] = useState("");
  const [purchaseId, setPurchaseId] = useState("");
  const [providerRef, setProviderRef] = useState("");
  const [offerId, setOfferId] = useState("");
  const [winningSide, setWinningSide] = useState("");

  const load = useCallback(async () => {
    const g = await api("/api/admin/gambits");
    if (g.ok) {
      const s = g.json.settings as Settings;
      setSettings(s);
      setVault((g.json.vault as Vault | null) ?? null);
      setPrice(s.madxUsdPrice === null ? "" : String(s.madxUsdPrice));
      setBudget(String(s.dailyBudget));
    } else setMsg(String(g.json.error ?? "Could not load."));
    const b = await api("/api/admin/bounty");
    if (b.ok) setQueue((b.json.reports as BountyRow[]) ?? []);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const patch = async (p: Record<string, unknown>) => {
    const r = await api("/api/admin/gambits", p);
    setMsg(r.ok ? "Saved." : String(r.json.error ?? "Not saved."));
    void load();
  };
  const triage = async (id: string, body: Record<string, unknown>) => {
    const r = await api(`/api/admin/bounty/${id}`, body);
    setMsg(r.ok ? "Updated." : String(r.json.error ?? "Not updated."));
    void load();
  };

  if (!settings) return <div style={card}>{msg ?? "Loading…"}</div>;
  const v = vault && "vaultBalance" in vault ? vault : null;

  return (
    <div style={{ display: "grid", gap: 16, maxWidth: 980, margin: "0 auto", color: "#f4efe6" }}>
      <h1 style={{ margin: 0 }}>GamBits · bug bounty · P2P</h1>
      {msg ? <div role="status" style={{ color: "#d69d41" }}>{msg}</div> : null}

      <section style={card}>
        <h2 style={{ margin: 0, fontSize: 18 }}>Switches</h2>
        {(
          [
            ["earningEnabled", "Earning (pinball, time on platform, social, bounty-adjacent activity)"],
            ["swapsEnabled", "GamBits to $MADx swaps (also needs a fresh $MADx price)"],
            ["purchasesEnabled", "Buying GamBits, for the whole platform"],
          ] as const
        ).map(([k, label]) => (
          <label key={k} style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
            {label}
            <input type="checkbox" checked={settings[k]} onChange={(e) => void patch({ [k]: e.target.checked })} />
          </label>
        ))}
        <div style={{ fontSize: 12, opacity: 0.8 }}>Buying is on for these tiers only (and only when the platform switch is on):</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
          {TIERS.map(([id, label]) => (
            <label key={id} style={{ display: "flex", gap: 6 }}>
              <input
                type="checkbox"
                checked={settings.purchaseTiers.includes(id)}
                onChange={(e) => void patch({ purchaseTiers: e.target.checked ? [...settings.purchaseTiers, id] : settings.purchaseTiers.filter((t) => t !== id) })}
              />
              {label}
            </label>
          ))}
        </div>
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          $MADx price (USD)
          <input style={field} value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" aria-label="MADx price in USD" />
          <button type="button" onClick={() => void patch({ madxUsdPrice: price.trim() === "" ? null : Number(price) })}>Set</button>
          <span style={{ fontSize: 12, opacity: 0.8 }}>
            {settings.madxPriceSetAt ? `set ${new Date(settings.madxPriceSetAt).toLocaleString()} (swaps refuse a price older than 24 hours)` : "not set: swaps are refused"}
          </span>
        </label>
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          Daily budget (GamBits the reserve may pay out a UTC day; 0 pays nothing)
          <input style={field} value={budget} onChange={(e) => setBudget(e.target.value)} inputMode="numeric" aria-label="Daily budget" />
          <button type="button" onClick={() => void patch({ dailyBudget: Number(budget) })}>Set</button>
        </label>
        <div style={{ fontSize: 11, opacity: 0.7 }}>Last changed by {settings.updatedBy ?? "nobody"}.</div>
      </section>

      <section style={card}>
        <h2 style={{ margin: 0, fontSize: 18 }}>Reserve vault</h2>
        {!canVault ? (
          <div style={{ fontSize: 13 }}>Only the master admin can open the vault.</div>
        ) : vault && "status" in vault ? (
          <div style={{ fontSize: 13 }}>The vault is locked: GAMBITS_VAULT_KEY is not set on this deployment.</div>
        ) : v ? (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 8, fontFamily: MONO, fontSize: 13 }}>
              <span>Vault: {fmt(v.vaultBalance)}</span>
              <span>In {fmt(v.wallets)} wallets: {fmt(v.walletsTotal)}</span>
              <span style={{ color: v.conserved ? "#d69d41" : "#f5242a" }}>Sum = 10,000,000,000: {v.funded ? (v.conserved ? "yes" : "NO") : "not funded yet"}</span>
              <span style={{ color: v.chainBreakAt === null ? "#d69d41" : "#f5242a" }}>
                Hash chain ({fmt(v.entries)} entries): {v.chainBreakAt === null ? "intact" : `BROKEN at entry ${v.chainBreakAt}`}
              </span>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", fontSize: 12 }}>
                <tbody>
                  {v.recent.map((e) => (
                    <tr key={e.id}>
                      <td>#{e.id}</td>
                      <td>{e.kind}{e.rule ? ` · ${e.rule}` : ""}</td>
                      <td style={{ fontFamily: MONO, textAlign: "right" }}>{fmt(e.amount)}</td>
                      <td style={{ opacity: 0.8 }}>{e.memo ?? ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </section>

      <section style={card}>
        <h2 style={{ margin: 0, fontSize: 18 }}>Purchases</h2>
        <div style={{ fontSize: 12, opacity: 0.8 }}>Payments confirmed outside the provider webhook: enter the purchase id and the payment&apos;s own reference.</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input style={{ ...field, flex: 2, fontFamily: MONO }} placeholder="Purchase id" value={purchaseId} onChange={(e) => setPurchaseId(e.target.value)} aria-label="Purchase id" />
          <input style={{ ...field, flex: 2 }} placeholder="Payment reference" value={providerRef} onChange={(e) => setProviderRef(e.target.value)} aria-label="Payment reference" />
          <button type="button" onClick={async () => { const r = await api(`/api/admin/gambits/purchases/${purchaseId}`, { action: "confirm", providerRef }); setMsg(r.ok ? "Credited." : String(r.json.error ?? r.json.status ?? "Not credited.")); }}>Confirm</button>
          <button type="button" onClick={async () => { const r = await api(`/api/admin/gambits/purchases/${purchaseId}`, { action: "cancel" }); setMsg(r.ok ? "Cancelled." : "Not cancelled."); }}>Cancel</button>
        </div>
      </section>

      <section style={card}>
        <h2 style={{ margin: 0, fontSize: 18 }}>Bug bounty queue ({queue.length})</h2>
        {queue.map((r) => (
          <BountyCard key={r.id} r={r} onTriage={triage} />
        ))}
      </section>

      <section style={card}>
        <h2 style={{ margin: 0, fontSize: 18 }}>P2P</h2>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" onClick={async () => { const r = await api("/api/admin/p2p", { action: "expire" }); setMsg(r.ok ? `Refunded ${String(r.json.expired)} expired challenges.` : "Failed."); }}>Refund expired challenges</button>
          <input style={{ ...field, flex: 2, fontFamily: MONO }} placeholder="Challenge id" value={offerId} onChange={(e) => setOfferId(e.target.value)} aria-label="Challenge id" />
          <input style={{ ...field, flex: 1 }} placeholder="Winning side" value={winningSide} onChange={(e) => setWinningSide(e.target.value)} aria-label="Winning side" />
          <button type="button" onClick={async () => { const r = await api(`/api/admin/p2p/${offerId}`, { action: "settle", winningSide }); setMsg(r.ok ? "Settled." : String(r.json.error ?? "Not settled.")); }}>Settle</button>
          <button type="button" onClick={async () => { const r = await api(`/api/admin/p2p/${offerId}`, { action: "void" }); setMsg(r.ok ? "Voided: both stakes refunded." : String(r.json.error ?? "Not voided.")); }}>Void</button>
        </div>
      </section>
    </div>
  );
}

function BountyCard({ r, onTriage }: { r: BountyRow; onTriage: (id: string, body: Record<string, unknown>) => Promise<void> }) {
  const [sev, setSev] = useState(r.severityFinal ?? r.severity);
  const [reward, setReward] = useState("");
  const [dup, setDup] = useState("");
  const [note, setNote] = useState("");
  return (
    <article style={{ borderTop: "1px solid rgba(214,157,65,.2)", paddingTop: 8, display: "grid", gap: 6 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <strong>{r.title}</strong>
        <span style={{ fontFamily: MONO }}>{r.status} · {r.component} · {r.severity}</span>
      </div>
      <div style={{ fontFamily: MONO, fontSize: 11, opacity: 0.7 }}>{r.id} · {r.reporter}</div>
      <p style={{ margin: 0, whiteSpace: "pre-wrap", fontSize: 13 }}>{r.description}</p>
      {r.steps ? <p style={{ margin: 0, whiteSpace: "pre-wrap", fontSize: 12.5, opacity: 0.85 }}>Steps: {r.steps}</p> : null}
      {r.impact ? <p style={{ margin: 0, whiteSpace: "pre-wrap", fontSize: 12.5, opacity: 0.85 }}>Impact: {r.impact}</p> : null}
      {r.attachments.map((a) => (
        <a key={a} href={a} target="_blank" rel="noopener noreferrer nofollow" style={{ fontSize: 12 }}>{a}</a>
      ))}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        <select style={field} value={sev} onChange={(e) => setSev(e.target.value)} aria-label="Final severity">
          {["low", "medium", "high", "critical"].map((s) => <option key={s}>{s}</option>)}
        </select>
        <input style={{ ...field, width: 130 }} placeholder="Reward GamBits" value={reward} onChange={(e) => setReward(e.target.value)} inputMode="numeric" aria-label="Reward in GamBits" />
        <input style={{ ...field, width: 150, fontFamily: MONO }} placeholder="Duplicate of (id)" value={dup} onChange={(e) => setDup(e.target.value)} aria-label="Duplicate of" />
        <input style={{ ...field, flex: 1 }} placeholder="Note" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note" />
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {(["triaged", "accepted", "fixed", "invalid", "wont_fix"] as const).map((to) => (
          <button key={to} type="button" onClick={() => void onTriage(r.id, { to, severityFinal: sev, note })}>{to}</button>
        ))}
        <button type="button" onClick={() => void onTriage(r.id, { to: "duplicate", duplicateOf: dup, note })}>duplicate</button>
        <button type="button" onClick={() => void onTriage(r.id, { to: "rewarded", severityFinal: sev, rewardGamBits: Number(reward), note })}>reward from the vault</button>
      </div>
    </article>
  );
}
