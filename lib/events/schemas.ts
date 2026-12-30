import { z } from "zod";
import { LOCAL_EVENT_CATEGORIES, LOCAL_EVENT_TIMEZONES } from "./types";
import { validateSafeExternalUrl } from "@/lib/utils/mediaUrls";
import { getTodayIstYyyyMmDd } from "@/lib/utils/dateFormat";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^\d{2}:\d{2}(:\d{2})?$/;

const ALLOWED_TIMEZONE_VALUES = LOCAL_EVENT_TIMEZONES.map((t) => t.value) as [
  (typeof LOCAL_EVENT_TIMEZONES)[number]["value"],
  ...(typeof LOCAL_EVENT_TIMEZONES)[number]["value"][]
];

export const upsertLocalEventSchema = z
  .object({
    eventId: z.string().uuid("Invalid event ID.").optional().nullable(),
    title: z
      .string()
      .trim()
      .min(4, "Event title must be at least 4 characters.")
      .max(140, "Event title cannot exceed 140 characters."),
    category: z.enum(LOCAL_EVENT_CATEGORIES, {
      message: "Please choose a valid event category.",
    }),
    description: z
      .string()
      .trim()
      .min(15, "Event description must be at least 15 characters.")
      .max(4000, "Event description cannot exceed 4000 characters."),
    eventDate: z
      .string()
      .regex(DATE_REGEX, "Event date must use YYYY-MM-DD format.")
      .refine((val) => val <= getTodayIstYyyyMmDd(730), {
        message: "Event date cannot be more than 2 years in the future.",
      }),
    startTime: z
      .string()
      .regex(TIME_REGEX, "Start time must use HH:MM format."),
    endTime: z
      .string()
      .optional()
      .nullable()
      .transform((val) => (val && val.trim().length > 0 ? val.trim() : null))
      .refine((val) => val === null || TIME_REGEX.test(val), {
        message: "End time must use HH:MM format.",
      }),
    eventTimezone: z
      .enum(ALLOWED_TIMEZONE_VALUES)
      .default("Asia/Kolkata"),
    city: z
      .string()
      .trim()
      .min(2, "City is required.")
      .max(100, "City cannot exceed 100 characters."),
    state: z
      .string()
      .trim()
      .max(100, "State cannot exceed 100 characters.")
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    venueName: z
      .string()
      .trim()
      .min(2, "Venue name is required.")
      .max(160, "Venue name cannot exceed 160 characters."),
    venueAddress: z
      .string()
      .trim()
      .max(300, "Venue address cannot exceed 300 characters.")
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    requestedVenueId: z
      .string()
      .uuid("Invalid registered venue selection.")
      .optional()
      .nullable(),
    posterUrl: z
      .string()
      .trim()
      .max(1000, "Poster URL is too long.")
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    ticketUrl: z
      .string()
      .trim()
      .max(1000, "Ticket URL is too long.")
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    status: z.enum(["draft", "published"], {
      message: "Status must be draft or published.",
    }),
    invitedArtistIds: z
      .array(z.string().uuid("Invalid invited Artist ID."))
      .max(20, "You can invite at most 20 artists per event.")
      .optional()
      .nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.endTime && data.endTime.slice(0, 5) <= data.startTime.slice(0, 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endTime"],
        message: "End time must be strictly after start time.",
      });
    }

    if (data.posterUrl) {
      const posterCheck = validateSafeExternalUrl(data.posterUrl, {
        label: "Event poster URL",
        requireHttps: true,
      });
      if (!posterCheck.isValid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["posterUrl"],
          message:
            posterCheck.error ||
            "Event poster URL must be a valid https:// image link.",
        });
      }
    }

    if (data.ticketUrl) {
      const ticketCheck = validateSafeExternalUrl(data.ticketUrl, {
        label: "Ticket / Booking URL",
        requireHttps: false,
      });
      if (!ticketCheck.isValid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["ticketUrl"],
          message:
            ticketCheck.error ||
            "Ticket link must start with https:// or http://.",
        });
      }
    }
  });

export const adminModerateLocalEventSchema = z.object({
  eventId: z.string().uuid("Invalid event ID."),
  action: z.enum(["remove_event", "restore_event"]),
  reason: z
    .string()
    .trim()
    .min(5, "Moderation reason must be at least 5 characters.")
    .max(1000, "Moderation reason cannot exceed 1000 characters."),
});

export const eventVenueSettingsSchema = z.object({
  allowArtistVenueRequests: z.boolean(),
  publicVenueTagline: z
    .string()
    .trim()
    .max(240, "Public tagline cannot exceed 240 characters.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  publicVenueAddress: z
    .string()
    .trim()
    .max(300, "Public venue address cannot exceed 300 characters.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
});
