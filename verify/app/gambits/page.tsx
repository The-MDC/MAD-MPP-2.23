import { OMShell, Headline } from "@/components/om-ui";
import { GamBitsWallet } from "@/components/gambits/gambits-ui";

export const metadata = { title: "Your GamBits · MAD Gambit" };

export default function GamBitsPage() {
  return (
    <OMShell title="GamBits" back={{ href: "/profile", label: "Profile" }}>
      <section className="mg-seam">
        <Headline lead="Earn it." punch="Swap" tail="it." size={42} sub="GamBits come from the reserve and go back to it. 100,000 GamBits swap for $10 worth of $MADx. Not transferable, not wages." />
      </section>
      <GamBitsWallet />
    </OMShell>
  );
}
