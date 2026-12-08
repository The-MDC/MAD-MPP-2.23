"use client";

import React, { useCallback, useEffect, useState } from "react";
import { INK, INSTRUMENT_FONT } from "@/lib/gambit-design-tokens";
import { FACTION_ART, RARITY_FRAME, subjectProblem, type FactionId } from "@/lib/card-art-prompt";

const card: React.CSSProperties = { background: INK.bgPanel, border: `1px solid ${INK.border}`, borderRadius: 12, padding: 16, display: "grid", gap: 10 };
const label: React.CSSProperties = { fontFamily: INSTRUMENT_FONT, fontSize: 11, letterSpacing: 2, fontWeight: 900, color: INK.gold, textTransform: "uppercase" };
const field: React.CSSProperties = { background: INK.bgCard, color: INK.white, border: `1px solid ${INK.borderGold}`, borderRadius: 8, padding: "9px 12px", fontSize: 14, minHeight: 40, width: "100%" };
const btn: React.CSSProperties = { ...field, width: "auto", fontWeight: 700, cursor: "pointer", textDecoration: "none", display: "inline-flex", alignItems: "center" };

const source = (file: string) => `/api/admin/card-art?file=${encodeURIComponent(file)}`;

export default function AdminCardArt() {
  const [faction, setFaction] = useState<FactionId>("disruptors");
  const [rarity, setRarity] = useState("Common");
  const [subject, setSubject] = useState("");
  const [drafts, setDrafts] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(() => {
    fetch("/api/admin/card-art")
      .then((r) => r.json())
      .then((d) => (d?.success ? setDrafts(d.drafts) : setMessage(d?.error ?? "Could not read drafts.")))
      .catch(() => setMessage("Could not read drafts."));
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    const problem = subjectProblem(subject);
    if (problem) { setMessage(problem); return; }
    setBusy(true);
    setMessage("Generating. This can take up to a minute.");
    try {
      const res = await fetch("/api/admin/card-art", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ faction, rarity, subject }) });
      const d = await res.json();
      setMessage(d.success ? "Draft saved." : d.error ?? "That did not work.");
      if (d.success) refresh();
    } catch {
      setMessage("Could not reach the server.");
    }
    setBusy(false);
  }

  async function remove(file: string) {
    if (!window.confirm("Delete this draft image?")) return;
    const res = await fetch(source(file), { method: "DELETE" }).catch(() => null);
    if (!res?.ok) setMessage("Could not delete the draft.");
    refresh();
  }

  return (
    <main style={{ minHeight: "100vh", background: INK.bgDeep, color: INK.white, padding: "20px 16px 60px" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto", display: "grid", gap: 16 }}>
        <header style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "space-between", alignItems: "center" }}>
          <div style={label}>MAD Gambit · Card art</div>
          <a href="/admin" style={btn}>Back to admin</a>
        </header>

        <form onSubmit={generate} style={card} aria-label="New card draft">
          <div style={label}>New draft · roles only, never a real person</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 10 }}>
            <label>
              Faction
              <select value={faction} onChange={(e) => setFaction(e.target.value as FactionId)} style={field}>
                {Object.entries(FACTION_ART).map(([id, f]) => <option key={id} value={id}>{f.display}</option>)}
              </select>
            </label>
            <label>
              Rarity
              <select value={rarity} onChange={(e) => setRarity(e.target.value)} style={field}>
                {Object.keys(RARITY_FRAME).map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
          </div>
          <label>
            Character
            <textarea value={subject} onChange={(e) => setSubject(e.target.value)} rows={3} maxLength={300} placeholder={FACTION_ART[faction].examples[0]} style={field} />
          </label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button type="submit" disabled={busy} style={btn}>{busy ? "Generating…" : "Generate"}</button>
            {FACTION_ART[faction].examples.map((example, i) => (
              <button key={example} type="button" onClick={() => setSubject(example)} style={btn}>Example {i + 1}</button>
            ))}
          </div>
          <p role="status" style={{ margin: 0, color: INK.muted, fontSize: 13 }}>{message}</p>
        </form>

        <section style={card} aria-label="Drafts">
          <div style={label}>Drafts · private until approved</div>
          {drafts.length === 0 && <p style={{ margin: 0, color: INK.muted }}>No drafts yet.</p>}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(200px,1fr))", gap: 12 }}>
            {drafts.map((file) => (
              <figure key={file} style={{ margin: 0, display: "grid", gap: 6 }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- private, admin-only image; no optimiser */}
                <img src={source(file)} alt={file.split("/").pop()} width={832} height={1216} loading="lazy" style={{ width: "100%", height: "auto", borderRadius: 8 }} />
                <figcaption style={{ color: INK.muted, fontSize: 11, wordBreak: "break-all" }}>{file.split("/").pop()}</figcaption>
                <div style={{ display: "flex", gap: 8 }}>
                  <a href={source(file)} download={file.split("/").pop()} style={btn}>Download</a>
                  <button type="button" onClick={() => remove(file)} style={btn}>Delete</button>
                </div>
              </figure>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
