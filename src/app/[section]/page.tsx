import { Portal } from "@/components/portal";
import { requirePortalIdentity } from "@/lib/auth";
import { loadPortalData } from "@/lib/portal-data";

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const { member, demoMode } = await requirePortalIdentity();
  const initialData = member ? await loadPortalData(member.role) : null;
  return <Portal initialView={section} member={member} demoMode={demoMode} initialData={initialData} />;
}
