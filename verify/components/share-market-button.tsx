"use client";

/**
 * MAD Gambit — share a market. The phone's share sheet where there is one, the clipboard otherwise, and a
 * plain "Copied" or "Couldn't copy" answer either way. The text comes from shareMessage() (lib/creator-tools.ts):
 * the question, where the book leans, and the market's own link — no tracking parameters.
 */
import React, { useEffect, useRef, useState } from "react";
import { shareMessage } from "@/lib/creator-tools";
import type { OMMarket } from "@/lib/open-markets";

type State = "idle" | "copied" | "failed";

export default function ShareMarketButton({
  market, className = "mg-btn-ghost", style, label = "Share",
}: {
  market: Pick<OMMarket, "id" | "title" | "outcomes" | "b">;
  className?: string;
  style?: React.CSSProperties;
  label?: string;
}) {
  const [state, setState] = useState<State>("idle");
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

  const flash = (next: State) => {
    setState(next);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 2200);
  };

  const share = async () => {
    const url = `${window.location.origin}/open-markets/${encodeURIComponent(market.id)}`;
    const text = shareMessage(market, url);
    const nav = window.navigator as Navigator & { share?: (d: { title?: string; text?: string }) => Promise<void> };
    if (typeof nav.share === "function") {
      try {
        await nav.share({ title: market.title, text });
        return;
      } catch (e) {
        // The person closed the sheet: say nothing. Anything else falls through to the clipboard.
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await nav.clipboard.writeText(text);
      flash("copied");
    } catch {
      flash("failed");
    }
  };

  return (
    <button type="button" className={className} onClick={share} aria-live="polite"
      style={{ minHeight: 44, minWidth: 44, fontSize: 12, ...style }}>
      {state === "copied" ? "Link copied" : state === "failed" ? "Couldn't copy" : label}
    </button>
  );
}
