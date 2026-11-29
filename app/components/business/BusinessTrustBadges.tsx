import { PARTNERSHIP_DISCLAIMER } from "@/lib/gigs/types";

interface BusinessTrustBadgesProps {
  isVerified: boolean;
  isPartner: boolean;
  compact?: boolean;
  showRegisteredFallback?: boolean;
  showDisclaimer?: boolean;
  className?: string;
}

/**
 * Shared 3-tier Business trust badge renderer.
 * - Registered Business: neutral fallback pill (optional, dashboard/detail contexts)
 * - Verified Business: crisp blue-emerald verification indicator
 * - Our Partnered Business: distinct warm metallic gold/amber official partner badge
 * Both Verified Business and Our Partnered Business badges may be shown together.
 */
export default function BusinessTrustBadges({
  isVerified,
  isPartner,
  compact = false,
  showRegisteredFallback = false,
  showDisclaimer = false,
  className = "",
}: BusinessTrustBadgesProps) {
  const showRegistered = showRegisteredFallback && !isVerified && !isPartner;

  if (!isVerified && !isPartner && !showRegistered) {
    return null;
  }

  const sizeCls = compact
    ? "px-2 py-0.5 text-[10px]"
    : "px-2.5 py-0.5 text-[11px]";

  return (
    <div className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      {showRegistered && (
        <span
          className={`inline-flex items-center gap-1 rounded-full font-semibold bg-gray-100 text-gray-700 border border-gray-200 ${sizeCls}`}
        >
          Registered Business
        </span>
      )}

      {isVerified && (
        <span
          title="Identity & registration verified by The Artist Network."
          className={`inline-flex items-center gap-1 rounded-full font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 ${sizeCls}`}
        >
          <span aria-hidden="true">✓</span>
          <span>{compact ? "Verified" : "Verified Business"}</span>
        </span>
      )}

      {isPartner && (
        <span
          title={PARTNERSHIP_DISCLAIMER}
          className={`inline-flex items-center gap-1.5 rounded-full font-extrabold tracking-tight bg-gradient-to-r from-amber-100 via-yellow-50 to-amber-100 text-amber-950 border border-amber-300 shadow-2xs ring-1 ring-amber-300/60 ${sizeCls}`}
        >
          <span aria-hidden="true" className="text-amber-600">
            ★
          </span>
          <span>Our Partnered Business</span>
        </span>
      )}

      {showDisclaimer && isPartner && (
        <p className="w-full text-[11px] text-amber-900/80 leading-snug mt-1">
          {PARTNERSHIP_DISCLAIMER}
        </p>
      )}
    </div>
  );
}
