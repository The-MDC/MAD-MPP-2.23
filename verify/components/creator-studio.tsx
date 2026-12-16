"use client";

/**
 * MAD Gambit — Creator studio, the "My markets" block on /profile.
 *
 * What a creator looks for first, in order: what changed since they last looked, what they have earned (and how
 * much of it came from other people), where they stand on the ladder and what unlocks next, then each market
 * with one-tap Share and "Make another". Every number comes from creatorDashboard() in lib/creator-tools.ts,
 * which prices through splitFee(), so nothing here can drift from the engine.
 *
 * Demo floor only: the store is free-play $MADx in this browser, and no payout is promised.
 */
import React, { useEffect, useMemo, useState } from "react";
import { SectionTitle, Stat, GOLD, ROSSA, MUTED } from "@/components/om-ui";
import ShareMarketButton from "@/components/share-market-button";
import { useOpenMarkets } from "@/lib/open-markets-store";
import { madx, pct } from "@/lib/open-markets";
import { creatorDashboard, parseSnapshot, sinceLastLook, snapshotOf, type LookDelta, type LookSnapshot } from "@/lib/creator-tools";

const MONO = "ui-monospace, 'JetBrains Mono', monospace";
const SEEN_KEY = "mg_creator_seen_v1";
/** The highest rate a creator earns by following (25K+). 60% is for VIP seats and Triple 8 Golden Tickets, never an earned rung. */
const TOP_EARNED_BPS = 4000;

function ago(at: number, now: number): string {
  const min = Math.max(1, Math.round((now - at) / 60_000));
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

export default function CreatorStudio() {
  const s = useOpenMarkets();
  const dash = useMemo(
    () => creatorDashboard({ markets: s.markets, createdIds: s.createdIds, positions: s.positions, closed: s.closed }),
    [s.markets, s.createdIds, s.positions, s.closed],
  );
  const [delta, setDelta] = useState<LookDelta | null>(null);
  const [now, setNow] = useState(0);

  // Read the last snapshot once the store has hydrated, show the change, then remember today's numbers.
  const ready = s.markets.length > 0;
  useEffect(() => {
    if (!ready) return;
    const t = Date.now();
    setNow(t);
    let prev: LookSnapshot | null = null;
    try { prev = parseSnapshot(window.localStorage.getItem(SEEN_KEY)); } catch { /* storage off */ }
    setDelta(sinceLastLook(dash.rows, prev));
    try { window.localStorage.setItem(SEEN_KEY, JSON.stringify(snapshotOf(dash.rows, t))); } catch { /* storage off */ }
    // Once per visit: later trades on this page should not reset what "since you last looked" means.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const t = dash.totals;
  const next = dash.next && dash.next.shareBps <= TOP_EARNED_BPS ? dash.next : null;

  return (
    <section aria-label="Creator studio" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <SectionTitle explain="om-earn" right={<a href="/open-markets/create" style={{ color: ROSSA, fontSize: 12, fontWeight: 900, textDecoration: "none" }}>+ Create ›</a>}>
        Creator studio
      </SectionTitle>

      {delta && delta.newTraders + delta.newVolume > 0 ? (
        <div role="status" style={{ padding: "11px 14px", borderRadius: 14, background: "linear-gradient(90deg, rgba(214,157,65,.16), rgba(214,157,65,.04))", border: "1px solid rgba(214,157,65,.35)", fontSize: 12.5, lineHeight: 1.45 }}>
          Since you last looked ({ago(delta.since, now)}): <b>{delta.newTraders} new {delta.newTraders === 1 ? "trade" : "trades"}</b> and{" "}
          <b style={{ fontFamily: MONO }}>{madx(delta.newVolume)}</b> $MADx of volume on {delta.moved.length === 1 ? "one market" : `${delta.moved.length} markets`}.
        </div>
      ) : null}

      {t.markets ? (
        <>
          <div style={{ display: "flex", gap: 8 }}>
            <Stat k="Earned" v={madx(t.earnedFromOthers)} accent={GOLD} />
            <Stat k="Volume" v={madx(t.volume)} />
            <Stat k="Trades" v={String(t.traders)} />
          </div>
          <div style={{ fontSize: 11, color: MUTED, lineHeight: 1.5, marginTop: -2 }}>
            Earned counts other traders&apos; trades on your markets. Your own trades there add{" "}
            <span style={{ fontFamily: MONO }}>{madx(t.earnedFromSelf)}</span> on top. Demo floor: illustrative, not a payout.
          </div>
        </>
      ) : null}

      <div className="mg-tile" style={{ padding: "11px 14px", fontSize: 12, lineHeight: 1.5 }}>
        Your share: <b style={{ color: GOLD }}>{(dash.rung.shareBps / 100).toFixed(1)}%</b> of the 1.88% fee on your markets ({dash.rung.status}).
        {next ? (
          <> Next: <b>{(next.shareBps / 100).toFixed(1)}%</b> once you reach 25,000 followers ({next.followersToGo.toLocaleString("en-US")} to go).</>
        ) : (
          <> You are at the top earned rate. 60% is for VIP seats and Triple 8 Golden Ticket holders.</>
        )}
      </div>

      {dash.rows.length ? dash.rows.map((r) => {
        const href = `/open-markets/${encodeURIComponent(r.id)}`;
        const m = s.markets.find((x) => x.id === r.id);
        return (
          <div key={r.id} className="mg-tile" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
            <a href={href} style={{ display: "flex", gap: 12, alignItems: "center", textDecoration: "none", color: "inherit" }}>
              <span aria-hidden="true" style={{ fontSize: 22 }}>{r.emoji}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 13.5, fontWeight: 800, lineHeight: 1.35 }}>{r.title}</span>
                <span style={{ display: "block", fontSize: 11, color: MUTED, marginTop: 3 }}>
                  {r.cls === "prediction" ? "Prediction" : "Paseome"} · {r.traders} {r.traders === 1 ? "trade" : "trades"} · {madx(r.volume)} vol
                  {r.leader ? <> · leans <b style={{ color: "#f6f1e3" }}>{r.leader.label}</b> {pct(r.leader.p)}</> : null}
                </span>
              </span>
              <span style={{ flex: "none", textAlign: "right" }}>
                <span style={{ display: "block", fontFamily: MONO, fontSize: 14, fontWeight: 800 }} className="mg-gold-text">{madx(r.earnedFromOthers)}</span>
                <span style={{ display: "block", fontSize: 9.5, color: MUTED, fontWeight: 900, letterSpacing: 1, textTransform: "uppercase" }}>earned</span>
              </span>
            </a>
            <div style={{ display: "flex", gap: 8 }}>
              {m ? <ShareMarketButton market={m} style={{ flex: 1 }} /> : null}
              <a href={`/open-markets/create?from=${encodeURIComponent(r.id)}`} className="mg-btn-ghost"
                style={{ flex: 1, minHeight: 44, fontSize: 12, textDecoration: "none", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                Make another
              </a>
            </div>
          </div>
        );
      }) : (
        <div className="mg-tile" style={{ padding: 18, textAlign: "center", fontSize: 13, color: MUTED }}>
          You haven&apos;t minted a market yet. <a href="/open-markets/create" style={{ color: GOLD, fontWeight: 900 }}>Call it ›</a>
        </div>
      )}
    </section>
  );
}
