import { OMShell, Headline } from "@/components/om-ui";
import { ProfileGamBits } from "@/components/gambits/gambits-ui";

export const metadata = { title: "Market+ · MAD Gambit" };

const ROWS: Array<[string, string, string, string]> = [
  ["/open-markets", "Open markets", "Prediction and Conviction on one floor. Every price is a live book.", "Live"],
  ["/market-plus/p2p", "P2P challenges", "Head-to-head on any market's outcome, stakes in escrow, the winner takes the pot less the flat 1.88%. Its own feature, an extension of Market+.", "Live in beta"],
  ["/swap", "Swap and GamBits", "Swap GamBits for $MADx at $10 per 100,000. Crypto swaps and lending are previews.", "Live for GamBits"],
  ["/pinball", "GAFFE-O-MATIC", "The MADHAT'r roast pinball. The main way to earn GamBits.", "Live"],
];

export default function MarketPlusPage() {
  return (
    <OMShell title="Market+" back={{ href: "/profile", label: "Profile" }}>
      <section className="mg-seam">
        <Headline lead="One venue for" punch="Everything" size={42} sub="Market+ is the home of every digital asset and storyline on one flat 1.88% fee. Everything below is tied to your profile." />
      </section>
      <div style={{ display: "grid", gap: 10 }}>
        {ROWS.map(([href, title, body, chip]) => (
          <a key={href} href={href} className="mg-tile mg-tile-hover" style={{ padding: 16, display: "grid", gap: 4, textDecoration: "none", color: "inherit" }}>
            <span style={{ display: "flex", justifyContent: "space-between", fontWeight: 900 }}>{title}<span className="mg-chip">{chip}</span></span>
            <span style={{ fontSize: 12.5, opacity: 0.85 }}>{body}</span>
          </a>
        ))}
      </div>
      <ProfileGamBits />
    </OMShell>
  );
}
