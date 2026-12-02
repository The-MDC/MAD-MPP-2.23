import PinballGame from "@/components/pinball/pinball-game";
import { SkinProvider } from "@/components/skin-provider";

export const metadata = {
  title: "GAFFE-O-MATIC · the MADHAT'r roast pinball · MAD Gambit",
  description: "A free pinball game hosted by the MADHAT'r. You flip, he roasts. Honest physics, server-verified scores.",
};

export default function PinballPage() {
  return (
    <SkinProvider>
      <main style={{ minHeight: "100vh", padding: 16, background: "#0a0a0f" }}>
        <PinballGame />
      </main>
    </SkinProvider>
  );
}
