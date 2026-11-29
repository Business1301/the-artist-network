"use client";

import { useState } from "react";
import {
  BUSINESS_CATEGORY_LABELS,
  type BusinessOwnProfile,
} from "@/lib/gigs/types";
import { updateMyBusinessProfileAction } from "@/app/actions/businessDirectory";

interface BusinessProfileSettingsModalProps {
  isOpen: boolean;
  initialProfile: BusinessOwnProfile;
  onClose: () => void;
  onSuccess: (message: string) => Promise<void>;
}

const CATEGORY_OPTIONS = Object.entries(BUSINESS_CATEGORY_LABELS);

export default function BusinessProfileSettingsModal({
  isOpen,
  initialProfile,
  onClose,
  onSuccess,
}: BusinessProfileSettingsModalProps) {
  const [businessName, setBusinessName] = useState(
    initialProfile.business_name || ""
  );
  const [businessCategory, setBusinessCategory] = useState(
    initialProfile.business_category || "general_business"
  );
  const [city, setCity] = useState(initialProfile.city || "");
  const [state, setState] = useState(initialProfile.state || "");
  const [publicLocality, setPublicLocality] = useState(
    initialProfile.public_locality || ""
  );
  const [description, setDescription] = useState(
    initialProfile.description || ""
  );
  const [websiteUrl, setWebsiteUrl] = useState(initialProfile.website_url || "");
  const [instagramUrl, setInstagramUrl] = useState(
    initialProfile.instagram_url || ""
  );
  const [artistDirectoryVisible, setArtistDirectoryVisible] = useState(
    Boolean(initialProfile.artist_directory_visible)
  );

  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  if (!isOpen) return null;

  const isSuspended = initialProfile.account_status === "suspended";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isSuspended) return;

    setIsSaving(true);
    setFormError(null);
    setFieldErrors({});

    const res = await updateMyBusinessProfileAction({
      businessName,
      businessCategory:
        businessCategory as keyof typeof BUSINESS_CATEGORY_LABELS &
          (
            | "restaurant"
            | "live_music_venue"
            | "lounge_bar"
            | "cafe"
            | "hotel_resort"
            | "event_organizer"
            | "corporate"
            | "general_business"
            | "other"
          ),
      city,
      state,
      publicLocality,
      description,
      websiteUrl,
      instagramUrl,
      artistDirectoryVisible,
    });

    setIsSaving(false);

    if (!res.success) {
      setFormError(res.error || "Unable to save profile.");
      if (res.validationErrors) setFieldErrors(res.validationErrors);
      return;
    }

    await onSuccess(res.message || "Business profile saved.");
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="business-profile-modal-title"
    >
      <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-gray-100 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2
              id="business-profile-modal-title"
              className="text-lg sm:text-xl font-extrabold text-gray-900"
            >
              Business Profile &amp; Directory Visibility
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Update your public venue/organization details and control whether registered Artists can discover your Business in the Artist-only Directory.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings modal"
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
          >
            ✕
          </button>
        </div>

        {isSuspended && (
          <div className="mb-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
            <strong>Account Suspended:</strong> Profile edits and directory visibility changes are locked while your account is suspended.
          </div>
        )}

        {formError && (
          <div
            role="alert"
            className="mb-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800"
          >
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Consent & Visibility Policy Box */}
          <div className="p-4 rounded-2xl border border-purple-200 bg-purple-50/60 space-y-2.5">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={artistDirectoryVisible}
                onChange={(e) => setArtistDirectoryVisible(e.target.checked)}
                disabled={isSuspended}
                className="w-4 h-4 mt-0.5 rounded border-gray-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
              />
              <span className="text-xs text-gray-800 leading-relaxed">
                <strong className="block text-purple-950 font-bold mb-0.5">
                  List our Business in the Artist-Only Business Directory
                </strong>
                Allow logged-in Artist accounts to discover our Business name, category, city/locality, description, venue website/Instagram, open gigs, and Admin-verified badge (when verified) — even when no gigs are currently open.
              </span>
            </label>
            <p className="text-[11px] text-purple-900/80 pl-7 leading-relaxed">
              <strong>Privacy guarantee:</strong> Your designated Contact Name (
              <span className="font-semibold">{initialProfile.contact_name}</span>), account email, phone, and internal moderation records are{" "}
              <strong>never shared</strong>. When turned OFF, your venue profile, posted gigs, venue details, and Verified / Partner badges are completely hidden from Artist discovery while existing applications and booking records remain preserved.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Business / Venue Name *
              </label>
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                required
                disabled={isSuspended}
                placeholder="e.g. The Olive Courtyard"
                className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm outline-none focus:border-purple-600"
              />
              {fieldErrors.businessName?.[0] && (
                <p className="text-[11px] text-rose-600 mt-1 font-semibold">
                  {fieldErrors.businessName[0]}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Business Category *
              </label>
              <select
                value={businessCategory}
                onChange={(e) => setBusinessCategory(e.target.value)}
                disabled={isSuspended}
                className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm bg-white outline-none focus:border-purple-600"
              >
                {CATEGORY_OPTIONS.map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
              {fieldErrors.businessCategory?.[0] && (
                <p className="text-[11px] text-rose-600 mt-1 font-semibold">
                  {fieldErrors.businessCategory[0]}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                City
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                disabled={isSuspended}
                placeholder="e.g. Mumbai"
                className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm outline-none focus:border-purple-600"
              />
              {fieldErrors.city?.[0] && (
                <p className="text-[11px] text-rose-600 mt-1 font-semibold">
                  {fieldErrors.city[0]}
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                State
              </label>
              <input
                type="text"
                value={state}
                onChange={(e) => setState(e.target.value)}
                disabled={isSuspended}
                placeholder="e.g. Maharashtra"
                className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm outline-none focus:border-purple-600"
              />
              {fieldErrors.state?.[0] && (
                <p className="text-[11px] text-rose-600 mt-1 font-semibold">
                  {fieldErrors.state[0]}
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Neighborhood / Area
              </label>
              <input
                type="text"
                value={publicLocality}
                onChange={(e) => setPublicLocality(e.target.value)}
                disabled={isSuspended}
                placeholder="e.g. Bandra West"
                className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm outline-none focus:border-purple-600"
              />
              {fieldErrors.publicLocality?.[0] && (
                <p className="text-[11px] text-rose-600 mt-1 font-semibold">
                  {fieldErrors.publicLocality[0]}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              About Your Venue / Business (Public Venue Info Only)
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={isSuspended}
              placeholder="Describe your venue atmosphere, typical music/art programming, audience, or event needs. Avoid pasting personal phone numbers or personal emails here."
              className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm outline-none focus:border-purple-600"
            />
            {fieldErrors.description?.[0] && (
              <p className="text-[11px] text-rose-600 mt-1 font-semibold">
                {fieldErrors.description[0]}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Official Website (https://)
              </label>
              <input
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                disabled={isSuspended}
                placeholder="https://yourvenue.com"
                className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm outline-none focus:border-purple-600"
              />
              {fieldErrors.websiteUrl?.[0] && (
                <p className="text-[11px] text-rose-600 mt-1 font-semibold">
                  {fieldErrors.websiteUrl[0]}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Instagram Profile URL
              </label>
              <input
                type="url"
                value={instagramUrl}
                onChange={(e) => setInstagramUrl(e.target.value)}
                disabled={isSuspended}
                placeholder="https://instagram.com/yourvenue"
                className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm outline-none focus:border-purple-600"
              />
              {fieldErrors.instagramUrl?.[0] && (
                <p className="text-[11px] text-rose-600 mt-1 font-semibold">
                  {fieldErrors.instagramUrl[0]}
                </p>
              )}
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-end gap-3 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-gray-200 hover:bg-gray-50 text-xs font-semibold text-gray-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || isSuspended}
              className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-sm disabled:opacity-50 cursor-pointer transition-colors"
            >
              {isSaving ? "Saving..." : "Save Profile & Visibility"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
