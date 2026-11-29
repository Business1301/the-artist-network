import {
  getAdminBusinessAuditLogsAction,
  getAdminBusinessesAction,
  getAdminBusinessVerificationApplicationsAction,
} from "@/app/actions/adminBusiness";
import AdminBusinessesManager from "@/app/components/admin/AdminBusinessesManager";

export const instant = false;

interface AdminBusinessesPageProps {
  searchParams: Promise<{ filter?: string }>;
}

export default async function AdminBusinessesPage({
  searchParams,
}: AdminBusinessesPageProps) {
  const [
    resolvedParams,
    initialBusinesses,
    initialVerificationApps,
    auditResult,
  ] = await Promise.all([
    searchParams,
    getAdminBusinessesAction(),
    getAdminBusinessVerificationApplicationsAction(),
    getAdminBusinessAuditLogsAction(1, 50),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">
          Business Verification &amp; Partnerships
        </h1>
        <p className="text-xs sm:text-sm text-gray-500 mt-1">
          Owner-only controls for inspecting private Business verification applications &amp; documents, managing Official Partnership requests, handling revocations with mandatory reasons, and viewing full audit history.
        </p>
      </div>

      <AdminBusinessesManager
        initialBusinesses={initialBusinesses}
        initialVerificationApps={initialVerificationApps}
        initialAuditLogs={auditResult.logs}
        initialAuditTotal={auditResult.totalCount}
        initialFilter={resolvedParams.filter}
      />
    </div>
  );
}
