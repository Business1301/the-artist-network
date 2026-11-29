import { getAdminBusinessesAction } from "@/app/actions/adminBusiness";
import AdminBusinessesManager from "@/app/components/admin/AdminBusinessesManager";

export const instant = false;

interface AdminBusinessesPageProps {
  searchParams: Promise<{ filter?: string }>;
}

export default async function AdminBusinessesPage({
  searchParams,
}: AdminBusinessesPageProps) {
  const [resolvedParams, initialBusinesses] = await Promise.all([
    searchParams,
    getAdminBusinessesAction(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">
          Business Verification &amp; Partnerships
        </h1>
        <p className="text-xs sm:text-sm text-gray-500 mt-1">
          Owner-only controls for verifying Business registrations, reviewing Official Partnership requests, managing revocations with mandatory reasons, and preserving immutable audit records.
        </p>
      </div>

      <AdminBusinessesManager
        initialBusinesses={initialBusinesses}
        initialFilter={resolvedParams.filter}
      />
    </div>
  );
}
