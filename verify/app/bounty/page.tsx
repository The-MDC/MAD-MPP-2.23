import { OMShell, Headline } from "@/components/om-ui";
import { BountyCenter } from "@/components/gambits/market-plus-ui";

export const metadata = { title: "Bug bounty · MAD Gambit" };

export default function BountyPage() {
  return (
    <OMShell title="Bug bounty" back={{ href: "/profile", label: "Profile" }}>
      <section className="mg-seam">
        <Headline lead="Break it." punch="Report" tail="it." size={42} sub="Find a real bug, report it privately, and be paid in GamBits from the reserve." />
      </section>
      <BountyCenter />
    </OMShell>
  );
}
