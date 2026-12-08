import AdminCardArt from "@/components/admin-card-art";
import { requireAdminPage } from "@/lib/admin-page";

export const metadata = { title: "MAD Gambit — Admin · Card art", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminCardArtPage() {
  await requireAdminPage("/admin/card-art", "gambits:manage");
  return <AdminCardArt />;
}
