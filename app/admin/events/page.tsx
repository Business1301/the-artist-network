import { getAdminLocalEventsAction } from "@/app/actions/adminEvents";
import AdminLocalEventsManager from "@/app/components/admin/AdminLocalEventsManager";

export const instant = false;

export default async function AdminLocalEventsPage() {
  const initialEvents = await getAdminLocalEventsAction("all", "all");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">
          Local Events Moderation
        </h1>
        <p className="text-xs sm:text-sm text-gray-500 mt-1">
          Inspect public and draft Local Events posted by Artists and Businesses. Remove spam, false claims, or policy-violating listings with an immutable audit trail.
        </p>
      </div>

      <AdminLocalEventsManager initialEvents={initialEvents} />
    </div>
  );
}
