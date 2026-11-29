"use client";

import { useState } from "react";
import type { AdminAuditRecord } from "@/app/actions/admin";
import type { AdminBusinessAuditRecord } from "@/lib/gigs/types";
import AuditLogViewer from "@/app/components/AuditLogViewer";
import AdminBusinessAuditViewer from "@/app/components/admin/AdminBusinessAuditViewer";

interface AdminAuditTabsProps {
  initialArtistLogs: AdminAuditRecord[];
  initialArtistTotal: number;
  initialBusinessLogs: AdminBusinessAuditRecord[];
  initialBusinessTotal: number;
  pageSize: number;
}

export default function AdminAuditTabs({
  initialArtistLogs,
  initialArtistTotal,
  initialBusinessLogs,
  initialBusinessTotal,
  pageSize,
}: AdminAuditTabsProps) {
  const [tab, setTab] = useState<"artists" | "businesses">("artists");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 pb-3">
        <button
          type="button"
          onClick={() => setTab("artists")}
          className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
            tab === "artists"
              ? "bg-purple-600 text-white border-purple-600 shadow-2xs"
              : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
          }`}
        >
          Artist Moderation Audit ({initialArtistTotal})
        </button>
        <button
          type="button"
          onClick={() => setTab("businesses")}
          className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
            tab === "businesses"
              ? "bg-amber-600 text-white border-amber-600 shadow-2xs"
              : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
          }`}
        >
          Business &amp; Partnership Audit ({initialBusinessTotal})
        </button>
      </div>

      {tab === "artists" ? (
        <AuditLogViewer
          initialLogs={initialArtistLogs}
          initialTotal={initialArtistTotal}
          pageSize={pageSize}
        />
      ) : (
        <AdminBusinessAuditViewer
          initialLogs={initialBusinessLogs}
          initialTotal={initialBusinessTotal}
          pageSize={pageSize}
        />
      )}
    </div>
  );
}
