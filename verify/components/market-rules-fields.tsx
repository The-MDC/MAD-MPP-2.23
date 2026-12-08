"use client";

/** What a market needs besides its question: when trading closes, and where the result can be checked. */
import React from "react";
import { CREATOR_MARKET, isoDayFromNow } from "@/lib/creator-market-limits";

export interface MarketRules {
  closesOn: string;
  sources: [string, string];
}
export const EMPTY_RULES: MarketRules = { closesOn: "", sources: ["", ""] };
export const rulesFilled = (r: MarketRules) => r.closesOn !== "" && r.sources.every((s) => s.trim() !== "");

const SOURCE_LABELS = ["Where the result will be shown", "A second, independent website"] as const;

export default function MarketRulesFields({
  value,
  onChange,
  inputStyle,
  labelColor,
}: {
  value: MarketRules;
  onChange: (next: MarketRules) => void;
  inputStyle: React.CSSProperties;
  labelColor: string;
}) {
  const input: React.CSSProperties = { display: "block", width: "100%", marginTop: 4, borderRadius: 8, padding: "8px 10px", fontSize: 13, ...inputStyle };
  const label: React.CSSProperties = { fontSize: 11, color: labelColor };
  const setSource = (i: 0 | 1, url: string) => {
    const sources: [string, string] = [value.sources[0], value.sources[1]];
    sources[i] = url;
    onChange({ ...value, sources });
  };

  return (
    <div style={{ display: "grid", gap: 8 }}>
      <label style={label}>
        Trading closes (end of day, UTC)
        <input
          type="date"
          min={isoDayFromNow(CREATOR_MARKET.MIN_DAYS)}
          max={isoDayFromNow(CREATOR_MARKET.MAX_DAYS)}
          value={value.closesOn}
          onChange={(e) => onChange({ ...value, closesOn: e.target.value })}
          style={input}
        />
      </label>
      {([0, 1] as const).map((i) => (
        <label key={i} style={label}>
          {SOURCE_LABELS[i]}
          <input type="url" inputMode="url" placeholder="https://" value={value.sources[i]} onChange={(e) => setSource(i, e.target.value)} style={input} />
        </label>
      ))}
      <p style={{ ...label, margin: 0 }}>Declaring a winner is not live yet, so a market that passes its deadline returns every stake.</p>
    </div>
  );
}
