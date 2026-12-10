import { Portal } from "@/components/portal";
import { requirePortalIdentity } from "@/lib/auth";
import { loadPortalData } from "@/lib/portal-data";

export default async function Home() {
  const { member, demoMode } = await requirePortalIdentity();
  const initialData = member ? await loadPortalData(member.role) : null;
  return <Portal initialView="dashboard" member={member} demoMode={demoMode} initialData={initialData} />;
}
