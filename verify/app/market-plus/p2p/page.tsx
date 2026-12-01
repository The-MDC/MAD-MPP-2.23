import { OMShell, Headline } from "@/components/om-ui";
import { P2PMarket } from "@/components/gambits/market-plus-ui";

export const metadata = { title: "P2P challenges · Market+ · MAD Gambit" };

export default function P2PPage() {
  return (
    <OMShell title="P2P challenges" back={{ href: "/market-plus", label: "Market+" }}>
      <section className="mg-seam">
        <Headline lead="Back your call" punch="Head to head" size={40} sub="An extension of Market+, and its own feature. Stakes sit in escrow; the winner takes both less the flat 1.88%." />
      </section>
      <P2PMarket />
    </OMShell>
  );
}
