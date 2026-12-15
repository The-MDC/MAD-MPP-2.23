"use client";

/**
 * The bug bounty centre and the P2P market (an extension of Market+, its own feature). Both are tied to the
 * signed-in profile: reports and challenges are filed and listed per profile, and rewards land in its GamBits.
 * User-written text is rendered as text, never as HTML.
 */
import React, { useCallback, useEffect, useState } from "react";
import { GOLD, LINE, MUTED, ROSSA, SectionTitle } from "@/components/om-ui";

const MONO = "ui-monospace, 'JetBrains Mono', monospace";
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const input: React.CSSProperties = { width: "100%", background: "#1a1c25", color: "#fff", border: `1px solid ${LINE}`, borderRadius: 8, padding: 8 };

async function postJson(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok && json.success !== false, status: res.status, json };
}

/* ── Bug bounty ─────────────────────────────────────────────────────────────────────────────────────────── */

interface Policy {
  version: string;
  rules: string[];
  bands: Record<string, [number, number]>;
  components: string[];
}

interface Report {
  id: string;
  title: string;
  component: string;
  severity: string;
  status: string;
  severityFinal: string | null;
  rewardGamBits: number;
  createdAt: string;
}

export function BountyCenter() {
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [optedIn, setOptedIn] = useState(false);
  const [hof, setHof] = useState(false);
  const [reports, setReports] = useState<Report[]>([]);
  const [fame, setFame] = useState<Array<{ who: string; rewarded: number }>>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [form, setForm] = useState({ title: "", component: "web-app", severity: "low", description: "", steps: "", impact: "", attachments: "" });

  const load = useCallback(async () => {
    const p = await fetch("/api/v1/bounty/profile", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    if (p?.policy) setPolicy(p.policy);
    setSignedIn(!!p?.signedIn);
    setOptedIn(!!p?.profile?.optedIn);
    setHof(!!p?.profile?.hallOfFame);
    if (p?.signedIn) {
      const r = await fetch("/api/v1/bounty/reports", { cache: "no-store" }).then((x) => x.json()).catch(() => null);
      setReports(r?.reports ?? []);
    }
    const f = await fetch("/api/v1/bounty/hall-of-fame").then((x) => x.json()).catch(() => null);
    setFame(f?.hallOfFame ?? []);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const setProfile = async (next: { optedIn: boolean; hallOfFame?: boolean }) => {
    const r = await postJson("/api/v1/bounty/profile", next);
    setMsg(r.ok ? "Saved." : String(r.json.error ?? "Could not save."));
    void load();
  };
  const submit = async () => {
    const r = await postJson("/api/v1/bounty/reports", {
      ...form,
      attachments: form.attachments.split(/\s+/).map((s) => s.trim()).filter(Boolean),
    });
    setMsg(r.ok ? `Report filed (${String(r.json.reportId).slice(0, 8)}). Thank you.` : `Not filed: ${String(r.json.error ?? "error")}.`);
    if (r.ok) setForm({ title: "", component: "web-app", severity: "low", description: "", steps: "", impact: "", attachments: "" });
    void load();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <section className="mg-tile" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
        <SectionTitle>The rules (version {policy?.version ?? "…"})</SectionTitle>
        <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4, fontSize: 13, color: "#d6cfbf" }}>
          {(policy?.rules ?? []).map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8, marginTop: 6 }}>
          {Object.entries(policy?.bands ?? {}).map(([sev, [lo, hi]]) => (
            <div key={sev} style={{ padding: 10, borderRadius: 12, border: `1px solid ${LINE}`, fontSize: 12 }}>
              <div style={{ textTransform: "capitalize", fontWeight: 900, color: sev === "critical" ? ROSSA : GOLD }}>{sev}</div>
              <div style={{ fontFamily: MONO }}>
                {fmt(lo)} to {fmt(hi)} GamBits
              </div>
            </div>
          ))}
        </div>
      </section>

      {!signedIn ? (
        <div className="mg-tile" style={{ padding: 16 }}>Sign in with your wallet to opt in and report.</div>
      ) : (
        <>
          <section className="mg-tile" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
              Opt in to the bug bounty (accepts the rules above)
              <input type="checkbox" checked={optedIn} onChange={(e) => void setProfile({ optedIn: e.target.checked })} />
            </label>
            <label style={{ display: "flex", justifyContent: "space-between", fontSize: 13, opacity: optedIn ? 1 : 0.5 }}>
              List me in the hall of fame (wallet shortened)
              <input type="checkbox" disabled={!optedIn} checked={hof} onChange={(e) => void setProfile({ optedIn: true, hallOfFame: e.target.checked })} />
            </label>
          </section>

          {optedIn ? (
            <section className="mg-tile" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
              <SectionTitle>Report a bug</SectionTitle>
              <input style={input} placeholder="Title (8 to 140 characters)" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} aria-label="Title" />
              <div style={{ display: "flex", gap: 8 }}>
                <select style={input} value={form.component} onChange={(e) => setForm({ ...form, component: e.target.value })} aria-label="Component">
                  {(policy?.components ?? []).map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
                <select style={input} value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })} aria-label="Severity">
                  {["low", "medium", "high", "critical"].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
              <textarea style={{ ...input, minHeight: 100 }} placeholder="What is wrong (30+ characters)" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} aria-label="Description" />
              <textarea style={{ ...input, minHeight: 80 }} placeholder="Steps to reproduce" value={form.steps} onChange={(e) => setForm({ ...form, steps: e.target.value })} aria-label="Steps" />
              <textarea style={{ ...input, minHeight: 60 }} placeholder="Impact" value={form.impact} onChange={(e) => setForm({ ...form, impact: e.target.value })} aria-label="Impact" />
              <input style={input} placeholder="Attachment links (https, space-separated, up to 5)" value={form.attachments} onChange={(e) => setForm({ ...form, attachments: e.target.value })} aria-label="Attachments" />
              <button type="button" className="mg-btn-gold" onClick={() => void submit()} style={{ minHeight: 48 }}>
                File the report
              </button>
            </section>
          ) : null}

          <section className="mg-tile" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 6 }}>
            <SectionTitle>Your reports</SectionTitle>
            {reports.length === 0 ? <div style={{ fontSize: 12.5, color: MUTED }}>None yet.</div> : null}
            {reports.map((r) => (
              <div key={r.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12.5, borderTop: `1px solid ${LINE}`, paddingTop: 6 }}>
                <span>
                  {r.title} <span style={{ color: MUTED }}>· {r.component} · {r.severityFinal ?? r.severity}</span>
                </span>
                <span style={{ fontFamily: MONO, color: r.status === "rewarded" ? GOLD : MUTED, whiteSpace: "nowrap" }}>
                  {r.status}
                  {r.rewardGamBits ? ` · +${fmt(r.rewardGamBits)}` : ""}
                </span>
              </div>
            ))}
          </section>
        </>
      )}

      {msg ? <div role="status" style={{ fontSize: 13, color: GOLD }}>{msg}</div> : null}

      <section className="mg-tile" style={{ padding: 16 }}>
        <SectionTitle>Hall of fame</SectionTitle>
        {fame.length === 0 ? <div style={{ fontSize: 12.5, color: MUTED }}>Be the first.</div> : null}
        {fame.map((f) => (
          <div key={f.who} style={{ display: "flex", justifyContent: "space-between", fontFamily: MONO, fontSize: 12.5 }}>
            <span>{f.who}</span>
            <span style={{ color: GOLD }}>{f.rewarded} rewarded</span>
          </div>
        ))}
      </section>
    </div>
  );
}

/* ── P2P market ─────────────────────────────────────────────────────────────────────────────────────────── */

interface Offer {
  id: string;
  maker: string;
  taker: string | null;
  acceptedBy: string | null;
  marketId: string;
  makerSide: string;
  stake: number;
  status: string;
  expiresAt: string;
  winner: string | null;
  rake: number;
}

const short = (w: string | null) => (w ? `${w.slice(0, 6)}…${w.slice(-4)}` : "anyone");

export function P2PMarket() {
  const [open, setOpen] = useState<Offer[]>([]);
  const [mine, setMine] = useState<Offer[]>([]);
  const [markets, setMarkets] = useState<Array<{ id: string; title: string }>>([]);
  const [form, setForm] = useState({ marketId: "", side: "YES", stake: 10, taker: "" });
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const o = await fetch("/api/v1/p2p/offers", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    setOpen(o?.open ?? []);
    setMine(o?.mine ?? []);
    const m = await fetch("/api/v1/markets?status=open&limit=50").then((r) => r.json()).catch(() => null);
    const list = (m?.markets ?? []) as Array<{ id: string; title?: string; question?: string }>;
    setMarkets(list.map((x) => ({ id: String(x.id), title: String(x.title ?? x.question ?? x.id) })));
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const create = async () => {
    const r = await postJson("/api/v1/p2p/offers", { marketId: form.marketId, side: form.side, stake: form.stake, taker: form.taker.trim() || null });
    setMsg(r.ok ? "Challenge posted. Your stake is in escrow." : `Not posted: ${String(r.json.error ?? "error")}.`);
    void load();
  };
  const act = async (id: string, action: "accept" | "cancel") => {
    const r = await postJson(`/api/v1/p2p/offers/${id}`, { action });
    setMsg(r.ok ? (action === "accept" ? "Accepted. Both stakes are in escrow." : "Cancelled. Your stake is back.") : `${String(r.json.error ?? "error")}.`);
    void load();
  };
  const stakeFee = Math.floor(form.stake * 2 * 188) / 10_000;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <section className="mg-tile" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
        <SectionTitle>Challenge someone</SectionTitle>
        <div style={{ fontSize: 12.5, color: "#d6cfbf", lineHeight: 1.5 }}>
          Pick a market and a side, stake beta points (no cash value), and name an opponent or leave it open to anyone. They have 48 hours to match it.
          When the market resolves, the winner takes both stakes less the platform&apos;s 1.88% on the pot. A void refunds both in full.
        </div>
        <select style={input} value={form.marketId} onChange={(e) => setForm({ ...form, marketId: e.target.value })} aria-label="Market">
          <option value="">Choose a market…</option>
          {markets.map((m) => (
            <option key={m.id} value={m.id}>
              {m.title}
            </option>
          ))}
        </select>
        <div style={{ display: "flex", gap: 8 }}>
          <input style={input} value={form.side} onChange={(e) => setForm({ ...form, side: e.target.value })} aria-label="Your side" />
          <input style={input} type="number" min={1} max={5000} value={form.stake} onChange={(e) => setForm({ ...form, stake: Number(e.target.value) || 0 })} aria-label="Stake" />
        </div>
        <input style={{ ...input, fontFamily: MONO }} placeholder="Opponent wallet (optional: blank = open to anyone)" value={form.taker} onChange={(e) => setForm({ ...form, taker: e.target.value })} aria-label="Opponent" />
        <div style={{ fontSize: 12, color: MUTED }}>
          Pot {form.stake * 2} $MADx · platform 1.88% = {stakeFee} · winner gets {Math.round((form.stake * 2 - stakeFee) * 1e6) / 1e6}
        </div>
        <button type="button" className="mg-btn-gold" disabled={!form.marketId || !(form.stake > 0)} onClick={() => void create()} style={{ minHeight: 48 }}>
          Post the challenge
        </button>
      </section>

      {msg ? <div role="status" style={{ fontSize: 13, color: GOLD }}>{msg}</div> : null}

      <section className="mg-tile" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 6 }}>
        <SectionTitle>Open challenges</SectionTitle>
        {open.length === 0 ? <div style={{ fontSize: 12.5, color: MUTED }}>None open right now.</div> : null}
        {open.map((o) => (
          <div key={o.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 12.5, borderTop: `1px solid ${LINE}`, paddingTop: 6 }}>
            <span>
              {short(o.maker)} backs <strong>{o.makerSide}</strong> on {o.marketId} for <span style={{ fontFamily: MONO, color: GOLD }}>{o.stake} $MADx</span>
            </span>
            <button type="button" className="mg-btn-ghost" onClick={() => void act(o.id, "accept")}>Take it</button>
          </div>
        ))}
      </section>

      <section className="mg-tile" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 6 }}>
        <SectionTitle>Your challenges</SectionTitle>
        {mine.length === 0 ? <div style={{ fontSize: 12.5, color: MUTED }}>None yet.</div> : null}
        {mine.map((o) => (
          <div key={o.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 12.5, borderTop: `1px solid ${LINE}`, paddingTop: 6 }}>
            <span>
              {o.makerSide} on {o.marketId} · {o.stake} $MADx · vs {short(o.acceptedBy ?? o.taker)}
            </span>
            <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span style={{ fontFamily: MONO, color: o.status === "settled" ? GOLD : MUTED }}>{o.status}</span>
              {o.status === "open" ? (
                <button type="button" className="mg-btn-ghost" onClick={() => void act(o.id, "cancel")}>Cancel</button>
              ) : null}
            </span>
          </div>
        ))}
      </section>
    </div>
  );
}
