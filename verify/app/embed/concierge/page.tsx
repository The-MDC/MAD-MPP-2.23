import MadGambitConcierge from "@/components/mad-gambit-concierge";

/**
 * The MADHAT'r concierge on its own, for the iframe on getmadg.com (founder ask, 2026-12-14). Replies still come
 * from this app's /api/concierge/chat, same-origin inside the frame. Only getmadg.com and madg.fun may frame this route: see the
 * /embed headers in next.config.ts and vercel.json.
 */
export const metadata = { title: "The MADHAT'r · MAD Gambit concierge" };

export default function ConciergeEmbedPage() {
  return (
    <main style={{ minHeight: "100dvh", padding: 0, background: "transparent" }}>
      <MadGambitConcierge uid="embed" embedded />
    </main>
  );
}
