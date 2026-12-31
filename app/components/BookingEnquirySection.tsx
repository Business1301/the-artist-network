"use client";

import { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";

const BookingEnquiryModal = dynamic(
  () => import("@/app/components/BookingEnquiryModal"),
  { ssr: false }
);

interface CurrentUser {
  id: string;
  email?: string;
  role: string;
  fullName: string;
}

interface BookingEnquirySectionProps {
  artistId: string;
  artistSlug: string;
  artistStageName: string;
  currentUser: CurrentUser | null;
}

export default function BookingEnquirySection({
  artistId,
  artistSlug,
  artistStageName,
  currentUser,
}: BookingEnquirySectionProps) {
  const [isOpen, setIsOpen] = useState(false);

  // Case A: Unauthenticated / Anonymous Visitor
  if (!currentUser) {
    return (
      <div className="bg-gradient-to-r from-blue-50/80 to-indigo-50/80 rounded-2xl border border-blue-200/80 p-5 sm:p-6 mb-10 shadow-xs">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="text-xl" aria-hidden="true">
                📅
              </span>
              <h3 className="text-base sm:text-lg font-black text-gray-900 tracking-tight">
                Plan an Event with {artistStageName}
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
              Sign in with an Individual or Business account to check availability and submit direct enquiries.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <Link
              href={`/login?redirectTo=/artists/${artistSlug}`}
              prefetch={false}
              className="flex-1 sm:flex-initial text-center bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl shadow-xs transition-colors"
            >
              Sign In
            </Link>
            <Link
              href={`/signup?role=individual&redirectTo=/artists/${artistSlug}`}
              prefetch={false}
              className="flex-1 sm:flex-initial text-center bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl shadow-xs transition-colors"
            >
              Join as Individual
            </Link>
            <Link
              href={`/signup?role=business&redirectTo=/artists/${artistSlug}`}
              prefetch={false}
              className="flex-1 sm:flex-initial text-center bg-white hover:bg-gray-50 text-gray-800 font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl border border-gray-300 shadow-xs transition-colors"
            >
              Join as Business
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Case B: Authenticated Artist
  if (currentUser.role === "artist") {
    const isSelf = currentUser.id === artistId;
    return (
      <div className="bg-gray-50 rounded-2xl border border-gray-200 p-4 sm:p-5 mb-10 text-xs sm:text-sm text-gray-600">
        <div className="flex items-center gap-2">
          <span className="text-base" aria-hidden="true">
            ℹ️
          </span>
          <span>
            {isSelf ? (
              <strong>This is your public artist profile.</strong>
            ) : (
              <span>
                You are logged in as an artist. Booking enquiries are submitted by business and client accounts.
              </span>
            )}
          </span>
        </div>
      </div>
    );
  }

  // Case C: Authenticated Admin
  if (currentUser.role === "admin") {
    return (
      <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-4 sm:p-5 mb-10 text-xs sm:text-sm text-amber-900">
        <div className="flex items-center gap-2">
          <span className="text-base" aria-hidden="true">
            🛡️
          </span>
          <span>
            <strong>Administrator Mode:</strong> Booking enquiry submissions are reserved for client and business accounts.
          </span>
        </div>
      </div>
    );
  }

  // Case D: Authenticated Business or Individual User (Actionable CTA & Modal)
  return (
    <>
      <div className="bg-gradient-to-r from-blue-600 to-indigo-700 text-white rounded-2xl p-5 sm:p-6 mb-10 shadow-md">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="text-xl" aria-hidden="true">
                ✨
              </span>
              <h3 className="text-lg sm:text-xl font-black tracking-tight text-white">
                Enquire About Booking {artistStageName}
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-blue-100 leading-relaxed max-w-xl">
              Submit your event date, type, requirements, and indicative budget directly to the artist. No booking fee or obligation.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className="w-full sm:w-auto px-6 py-3 bg-white text-blue-700 hover:bg-blue-50 font-black text-sm rounded-xl shadow-sm hover:shadow transition-all flex items-center justify-center gap-2 flex-shrink-0 cursor-pointer"
          >
            <span>📅</span>
            <span>Send Booking Enquiry</span>
          </button>
        </div>
      </div>

      {isOpen && (
        <BookingEnquiryModal
          artistId={artistId}
          artistStageName={artistStageName}
          userRole={currentUser.role}
          onClose={() => setIsOpen(false)}
        />
      )}
    </>
  );
}
