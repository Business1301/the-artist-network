"use client";

import { useState } from "react";
import type {
  AdminBusinessAuditRecord,
  AdminBusinessModerationAction,
} from "@/lib/gigs/types";
import { getAdminBusinessAuditLogsAction } from "@/app/actions/adminBusiness";

interface AdminBusinessAuditViewerProps {
  initialLogs: AdminBusinessAuditRecord[];
  initialTotal: number;
  pageSize: number;
}

const ACTION_BADGE: Record<
  AdminBusinessModerationAction,
  { label: string; cls: string }
> = {
  verify_business: {
    label: "Verify Biz",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  review_business_verification: {
    label: "Under Review",
    cls: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  reject_business_verification: {
    label: "Reject Verif",
    cls: "bg-rose-50 text-rose-700 border-rose-200",
  },
  unverify_business: {
    label: "Unverify Biz",
    cls: "bg-gray-100 text-gray-700 border-gray-200",
  },
  suspend_business: {
    label: "Suspend Biz",
    cls: "bg-rose-50 text-rose-700 border-rose-200",
  },
  reinstate_business: {
    label: "Reinstate Biz",
    cls: "bg-blue-50 text-blue-700 border-blue-200",
  },
  approve_partnership: {
    label: "Approve Partner",
    cls: "bg-amber-50 text-amber-900 border-amber-300",
  },
  reject_partnership: {
    label: "Reject Partner",
    cls: "bg-rose-50 text-rose-700 border-rose-200",
  },
  revoke_partnership: {
    label: "Revoke Partner",
    cls: "bg-rose-100 text-rose-800 border-rose-300",
  },
};

export default function AdminBusinessAuditViewer({
  initialLogs,
  initialTotal,
  pageSize,
}: AdminBusinessAuditViewerProps) {
  const [logs, setLogs] = useState<AdminBusinessAuditRecord[]>(initialLogs);
  const [total, setTotal] = useState<number>(initialTotal);
  const [page, setPage] = useState<number>(1);
  const [isLoading, setIsLoading] = useState(false);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const totalPages = Math.ceil(total / pageSize) || 1;

  async function handlePageChange(newPage: number) {
    if (newPage < 1 || newPage > totalPages) return;
    setIsLoading(true);
    try {
      const res = await getAdminBusinessAuditLogsAction(newPage, pageSize);
      setLogs(res.logs);
      setTotal(res.totalCount);
      setPage(newPage);
    } finally {
      setIsLoading(false);
    }
  }

  const expanded = expandedLogId
    ? logs.find((l) => l.id === expandedLogId) ?? null
    : null;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50/80 border-b border-gray-200 text-gray-500 font-semibold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-6 py-3.5">Timestamp</th>
                <th className="px-4 py-3.5">Action</th>
                <th className="px-4 py-3.5">Target Business</th>
                <th className="px-4 py-3.5">Administrator</th>
                <th className="px-4 py-3.5">Reason &amp; Transition</th>
                <th className="px-6 py-3.5 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-gray-700">
              {logs.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-12 text-center text-gray-400"
                  >
                    No business moderation or partnership audit entries recorded yet.
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const badge = ACTION_BADGE[log.action] || {
                    label: log.action,
                    cls: "bg-gray-100 text-gray-700 border-gray-200",
                  };
                  const isExpanded = expandedLogId === log.id;

                  return (
                    <tr
                      key={log.id}
                      className="hover:bg-gray-50/80 transition-colors"
                    >
                      <td className="px-6 py-4 font-mono text-[11px] text-gray-500 whitespace-nowrap">
                        {new Date(log.created_at).toLocaleString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold border uppercase tracking-wider ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-4 font-medium">
                        <div className="font-bold text-gray-900">
                          {log.target_business_name}
                        </div>
                        <div className="text-[10px] font-mono text-gray-400 truncate max-w-[120px]">
                          {log.target_business_id}
                        </div>
                      </td>
                      <td className="px-4 py-4 text-xs">
                        <div className="font-semibold text-gray-800">
                          {log.admin_name}
                        </div>
                        <div className="text-[10px] text-gray-500">
                          {log.admin_email}
                        </div>
                      </td>
                      <td className="px-4 py-4 text-xs space-y-0.5">
                        {log.details.previous_partner_status !==
                          log.details.new_partner_status && (
                          <div className="text-[11px]">
                            Partner:{" "}
                            <span className="text-gray-500">
                              {String(log.details.previous_partner_status)}
                            </span>{" "}
                            →{" "}
                            <strong className="text-gray-900">
                              {String(log.details.new_partner_status)}
                            </strong>
                          </div>
                        )}
                        {log.details.previous_verification_status !==
                          log.details.new_verification_status && (
                          <div className="text-[11px]">
                            Verified:{" "}
                            <span className="text-gray-500">
                              {String(log.details.previous_verification_status)}
                            </span>{" "}
                            →{" "}
                            <strong className="text-gray-900">
                              {String(log.details.new_verification_status)}
                            </strong>
                          </div>
                        )}
                        {log.reason && (
                          <div className="text-[11px] text-rose-700 italic max-w-xs truncate">
                            &ldquo;{log.reason}&rdquo;
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedLogId(isExpanded ? null : log.id)
                          }
                          className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-[10px] font-mono cursor-pointer"
                        >
                          {isExpanded ? "Hide JSON" : "{ } View"}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {expanded && (
          <div className="p-4 bg-gray-50 border-t border-gray-200">
            <pre className="text-[11px] font-mono text-gray-700 overflow-x-auto">
              {JSON.stringify(expanded.details, null, 2)}
            </pre>
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-gray-600">
          <span>
            Page {page} of {totalPages} ({total} events)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={isLoading || page <= 1}
              onClick={() => handlePageChange(page - 1)}
              className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white disabled:opacity-50 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={isLoading || page >= totalPages}
              onClick={() => handlePageChange(page + 1)}
              className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white disabled:opacity-50 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
