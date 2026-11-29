import { getAdminAuditLogs } from "@/app/actions/admin";
import { getAdminBusinessAuditLogsAction } from "@/app/actions/adminBusiness";
import AdminAuditTabs from "@/app/components/admin/AdminAuditTabs";

export const instant = false;

export default async function AuditLogsPage() {
  const [initialArtistData, initialBusinessData] = await Promise.all([
    getAdminAuditLogs(1, 25),
    getAdminBusinessAuditLogsAction(1, 25),
  ]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">
          Platform Moderation Audit Trail
        </h1>
        <p className="text-xs sm:text-sm text-gray-500 mt-1">
          Immutable audit records logged atomically with every Artist moderation and Business verification / partnership decision.
        </p>
      </div>

      <AdminAuditTabs
        initialArtistLogs={initialArtistData.logs}
        initialArtistTotal={initialArtistData.totalCount}
        initialBusinessLogs={initialBusinessData.logs}
        initialBusinessTotal={initialBusinessData.totalCount}
        pageSize={initialArtistData.pageSize}
      />
    </div>
  );
}

