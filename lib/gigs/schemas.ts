/**
 * The Artist Network — Phase 6B-1: Business Gigs & Applications
 * Zod Validation Schemas
 */

import { z } from "zod";
import { validateInstagramUrl } from "@/lib/utils/socialUrls";
import {
  getMaxEventIstDateStr,
  getTodayIstDateStr,
  istLocalInputToIso,
  toIstDateStr,
} from "./types";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^\d{2}:\d{2}(:\d{2})?$/;

const nullableBudgetField = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((val, ctx) => {
    if (val === undefined || val === null || val === "") return null;
    const n = typeof val === "number" ? val : Number(val.trim());
    if (Number.isNaN(n) || !Number.isFinite(n)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Budget must be a valid number in INR",
      });
      return z.NEVER;
    }
    if (n < 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Budget cannot be negative",
      });
      return z.NEVER;
    }
    if (n > 100_000_000) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Budget value is unrealistically high",
      });
      return z.NEVER;
    }
    return Math.round(n * 100) / 100;
  });

const gigBaseFields = z.object({
  title: z
    .string()
    .trim()
    .min(5, { message: "Title must be at least 5 characters" })
    .max(120, { message: "Title cannot exceed 120 characters" }),
  artistCategory: z
    .string()
    .trim()
    .min(2, { message: "Artist category is required" })
    .max(100, { message: "Artist category cannot exceed 100 characters" }),
  description: z
    .string()
    .trim()
    .min(20, { message: "Description must be at least 20 characters" })
    .max(3000, { message: "Description cannot exceed 3000 characters" }),
  requirements: z
    .string()
    .trim()
    .max(2000, { message: "Requirements cannot exceed 2000 characters" })
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  eventDate: z
    .string()
    .regex(DATE_REGEX, { message: "Event date must be YYYY-MM-DD" })
    .refine((d) => d >= getTodayIstDateStr(), {
      message: "Event date must be today or in the future (IST)",
    })
    .refine((d) => d <= getMaxEventIstDateStr(), {
      message: "Event date cannot be more than 2 years in advance",
    }),
  eventStartTime: z
    .string()
    .regex(TIME_REGEX, { message: "Start time must be HH:MM" }),
  eventEndTime: z
    .string()
    .optional()
    .nullable()
    .transform((v) => (v && v.trim().length > 0 ? v.trim() : null))
    .refine((v) => v === null || TIME_REGEX.test(v), {
      message: "End time must be HH:MM",
    }),
  city: z
    .string()
    .trim()
    .min(2, { message: "City is required" })
    .max(100, { message: "City cannot exceed 100 characters" }),
  venueLocation: z
    .string()
    .trim()
    .min(2, { message: "Venue / locality is required" })
    .max(200, { message: "Venue / locality cannot exceed 200 characters" }),
  compensationType: z.enum(["fixed", "range", "negotiable"], {
    message: "Select fixed, range, or negotiable compensation",
  }),
  budgetMin: nullableBudgetField,
  budgetMax: nullableBudgetField,
  applicationDeadline: z
    .string()
    .trim()
    .min(1, { message: "Application deadline is required" })
    .transform((val) => istLocalInputToIso(val))
    .refine((val) => !Number.isNaN(new Date(val).getTime()), {
      message: "Please enter a valid application deadline",
    })
    .refine((val) => new Date(val).getTime() > Date.now(), {
      message: "Application deadline must be in the future",
    }),
});

function validateGigRefinements(
  data: z.infer<typeof gigBaseFields>,
  ctx: z.RefinementCtx
) {
  if (data.compensationType === "fixed") {
    if (data.budgetMin === null || data.budgetMin <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["budgetMin"],
        message: "Fixed compensation requires a positive amount in INR",
      });
    }
  } else if (data.compensationType === "range") {
    if (data.budgetMin === null || data.budgetMin <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["budgetMin"],
        message: "Minimum budget in INR is required for range compensation",
      });
    }
    if (data.budgetMax === null || data.budgetMax <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["budgetMax"],
        message: "Maximum budget in INR is required for range compensation",
      });
    }
    if (
      data.budgetMin !== null &&
      data.budgetMax !== null &&
      data.budgetMax < data.budgetMin
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["budgetMax"],
        message: "Maximum budget must be greater than or equal to minimum budget",
      });
    }
  } else if (
    data.budgetMin !== null &&
    data.budgetMax !== null &&
    data.budgetMax < data.budgetMin
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["budgetMax"],
      message: "Maximum budget must be greater than or equal to minimum budget",
    });
  }

  const deadlineIstDate = toIstDateStr(data.applicationDeadline);
  if (deadlineIstDate && deadlineIstDate > data.eventDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["applicationDeadline"],
      message: "Application deadline cannot be after the event date",
    });
  }
}

export const createGigSchema = gigBaseFields.superRefine(validateGigRefinements);

export const updateGigSchema = gigBaseFields
  .extend({
    gigId: z.string().uuid({ message: "Invalid gig ID" }),
  })
  .superRefine((data, ctx) => validateGigRefinements(data, ctx));

export const setGigStatusSchema = z.object({
  gigId: z.string().uuid({ message: "Invalid gig ID" }),
  status: z.enum(["open", "closed", "withdrawn"], {
    message: "Status must be open, closed, or withdrawn",
  }),
});

export const submitGigApplicationSchema = z.object({
  gigId: z.string().uuid({ message: "Invalid gig ID" }),
  pitchMessage: z
    .string()
    .trim()
    .min(15, { message: "Your pitch must be at least 15 characters" })
    .max(2000, { message: "Pitch message cannot exceed 2000 characters" }),
  proposedFee: nullableBudgetField,
});

export const reviewGigApplicationSchema = z.object({
  applicationId: z.string().uuid({ message: "Invalid application ID" }),
  decision: z.enum(["shortlisted", "rejected"], {
    message: "Decision must be shortlisted or rejected",
  }),
  feedback: z
    .string()
    .trim()
    .max(1000, { message: "Feedback cannot exceed 1000 characters" })
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export type CreateGigInput = z.input<typeof createGigSchema>;
export type UpdateGigInput = z.input<typeof updateGigSchema>;
export type SubmitGigApplicationInput = z.input<typeof submitGigApplicationSchema>;
export type ReviewGigApplicationInput = z.input<typeof reviewGigApplicationSchema>;

export const BUSINESS_CATEGORY_VALUES = [
  "restaurant",
  "live_music_venue",
  "lounge_bar",
  "cafe",
  "hotel_resort",
  "event_organizer",
  "corporate",
  "general_business",
  "other",
] as const;

const optionalTrimmedText = (maxLen: number, label: string) =>
  z
    .string()
    .trim()
    .max(maxLen, { message: `${label} cannot exceed ${maxLen} characters` })
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

export const updateBusinessProfileSchema = z.object({
  businessName: z
    .string()
    .trim()
    .min(2, { message: "Business name must be at least 2 characters" })
    .max(120, { message: "Business name cannot exceed 120 characters" }),
  businessCategory: z.enum(BUSINESS_CATEGORY_VALUES, {
    message: "Please select a valid business category",
  }),
  city: optionalTrimmedText(100, "City"),
  state: optionalTrimmedText(100, "State"),
  publicLocality: optionalTrimmedText(150, "Neighborhood / locality"),
  description: optionalTrimmedText(2000, "Description"),
  websiteUrl: optionalTrimmedText(300, "Website URL").superRefine((val, ctx) => {
    if (!val) return;
    try {
      const u = new URL(val);
      if (u.protocol !== "https:") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Website URL must start with https://",
        });
      }
    } catch {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Please enter a valid https:// website URL",
      });
    }
  }),
  instagramUrl: optionalTrimmedText(300, "Instagram URL").superRefine((val, ctx) => {
    if (!val) return;
    const res = validateInstagramUrl(val);
    if (!res.isValid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: res.error || "Please enter a valid Instagram profile URL",
      });
    }
  }),
  artistDirectoryVisible: z.boolean(),
});

export const requestBusinessPartnershipSchema = z.object({
  requestNote: optionalTrimmedText(1000, "Partnership request note"),
});

export const setBusinessPartnershipVisibilitySchema = z.object({
  partnerOptIn: z.boolean(),
  partnerPublicDirectoryOptIn: z.boolean().optional(),
});

export const setArtistDirectoryVisibilitySchema = z.object({
  visible: z.boolean(),
});

export const BUSINESS_REGISTRATION_TYPES = [
  "gst",
  "fssai",
  "shop_act",
  "msme_udyam",
  "company_cin",
  "trade_license",
  "pan",
  "other",
] as const;

export const VERIFICATION_DOC_PATH_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.(pdf|jpg|jpeg|png|webp)$/i;

export const submitBusinessVerificationSchema = z.object({
  legalBusinessName: z
    .string()
    .trim()
    .min(2, { message: "Legal business name must be at least 2 characters" })
    .max(150, { message: "Legal business name cannot exceed 150 characters" }),
  businessCategory: z.enum(BUSINESS_CATEGORY_VALUES, {
    message: "Please select a valid business category",
  }),
  registeredCity: z
    .string()
    .trim()
    .min(2, { message: "Registered city must be at least 2 characters" })
    .max(100, { message: "Registered city cannot exceed 100 characters" }),
  registeredAddress: z
    .string()
    .trim()
    .min(5, { message: "Registered address must be at least 5 characters" })
    .max(300, { message: "Registered address cannot exceed 300 characters" }),
  officialContactName: z
    .string()
    .trim()
    .min(2, { message: "Official contact name must be at least 2 characters" })
    .max(120, { message: "Official contact name cannot exceed 120 characters" }),
  officialPhone: z
    .string()
    .trim()
    .min(7, { message: "Official contact phone is required" })
    .max(25, { message: "Official contact phone cannot exceed 25 characters" })
    .refine((val) => {
      const digits = val.replace(/\D/g, "");
      return digits.length >= 7 && digits.length <= 15;
    }, { message: "Enter a valid phone number (7–15 digits)" }),
  officialEmail: z
    .string()
    .trim()
    .toLowerCase()
    .min(5, { message: "Official business email is required" })
    .max(180, { message: "Official email cannot exceed 180 characters" })
    .regex(/^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/, {
      message: "Enter a valid official business email address",
    }),
  registrationType: z.enum(BUSINESS_REGISTRATION_TYPES, {
    message: "Select an official registration document type",
  }),
  registrationNumberRef: z
    .string()
    .trim()
    .min(3, { message: "Registration / license number is required" })
    .max(100, { message: "Registration reference cannot exceed 100 characters" }),
  supportingDocPaths: z
    .array(
      z
        .string()
        .trim()
        .refine(
          (val) =>
            !val.includes("..") &&
            !val.includes("://") &&
            !val.includes("\\") &&
            VERIFICATION_DOC_PATH_REGEX.test(val),
          {
            message:
              "Invalid supporting document reference. Upload PDF, JPG, PNG, or WEBP files directly.",
          }
        )
    )
    .min(1, { message: "Upload at least 1 supporting business document" })
    .max(5, { message: "Upload at most 5 supporting documents per application" })
    .refine((paths) => new Set(paths).size === paths.length, {
      message: "Duplicate document attachments detected",
    }),
  applicantNotes: optionalTrimmedText(1000, "Additional notes"),
});

export const adminModerateBusinessSchema = z
  .object({
    businessId: z.string().uuid({ message: "Invalid business ID format." }),
    action: z.enum([
      "verify_business",
      "review_business_verification",
      "reject_business_verification",
      "unverify_business",
      "suspend_business",
      "reinstate_business",
      "approve_partnership",
      "reject_partnership",
      "revoke_partnership",
    ]),
    reason: optionalTrimmedText(1000, "Reason"),
  })
  .superRefine((data, ctx) => {
    if (
      [
        "reject_business_verification",
        "unverify_business",
        "suspend_business",
        "reject_partnership",
        "revoke_partnership",
      ].includes(data.action) &&
      (!data.reason || data.reason.trim().length < 5)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reason"],
        message: "A specific reason (at least 5 characters) is required for this decision.",
      });
    }
  });

export type UpdateBusinessProfileInput = z.input<typeof updateBusinessProfileSchema>;
export type RequestBusinessPartnershipInput = z.input<
  typeof requestBusinessPartnershipSchema
>;
export type SetBusinessPartnershipVisibilityInput = z.input<
  typeof setBusinessPartnershipVisibilitySchema
>;
export type SetArtistDirectoryVisibilityInput = z.input<
  typeof setArtistDirectoryVisibilitySchema
>;
export type SubmitBusinessVerificationInput = z.input<
  typeof submitBusinessVerificationSchema
>;
export type AdminModerateBusinessInput = z.input<
  typeof adminModerateBusinessSchema
>;
