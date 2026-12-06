import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { SupportHeader } from "@/components/suporte/SupportHeader";
import { ClientHub360View } from "@/components/suporte/ClientHub360View";
import { ClientMonitoringStatusCard } from "@/components/suporte/ClientMonitoringStatusCard";
import { getClientSustainmentPortalSummaryAction } from "@/lib/actions/report-actions";

export const dynamic = "force-dynamic";

export default async function ClientePortalPage() {
  const session = await getSession();

  if (!session) {
    redirect("/suporte/login");
  }

  if (session.role === "SUPORTE") {
    redirect("/suporte/usuarios");
  }

  const portalSummaryRes = await getClientSustainmentPortalSummaryAction(
    session.userId
  );

  return (
    <div className="min-h-screen bg-[#f3f4f8]">
      <SupportHeader
        user={session}
        activeTab="cliente"
      />
      {portalSummaryRes.success && portalSummaryRes.data && (
        <ClientMonitoringStatusCard summary={portalSummaryRes.data} />
      )}
      <ClientHub360View
        user={session}
        initialClientId={session.userId}
      />
    </div>
  );
}
