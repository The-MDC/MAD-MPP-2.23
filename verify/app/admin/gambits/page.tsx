import { can } from "@/lib/admin-auth";
import { requireAdminPage } from "@/lib/admin-page";
import AdminGamBits from "@/components/gambits/admin-gambits";

export const metadata = { title: "MAD Gambit — Admin · GamBits", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminGamBitsPage() {
  const s = await requireAdminPage("/admin/gambits", "gambits:manage");
  return (
    <main style={{ minHeight: "100vh", padding: 16, background: "#0a0a0f" }}>
      <AdminGamBits canVault={can(s.role, "gambits:vault")} />
    </main>
  );
}
