const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const SHORT_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** Today's calendar date (`YYYY-MM-DD`) in Indian Standard Time (+05:30), identical in any host TZ. */
export function getTodayIstYyyyMmDd(offsetDays = 0): string {
  const ist = new Date(Date.now() + IST_OFFSET_MS + offsetDays * 86400000);
  return ist.toISOString().slice(0, 10);
}

/** Deterministic formatting of a `YYYY-MM-DD` calendar date string without host TZ drift. */
export function formatIstCalendarDate(
  dateStr: string,
  options?: { includeWeekday?: boolean }
): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!match) return dateStr;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (Number.isNaN(utc.getTime())) return dateStr;

  const weekday = options?.includeWeekday
    ? `${SHORT_WEEKDAYS[utc.getUTCDay()]}, `
    : "";
  return `${weekday}${utc.getUTCDate()} ${SHORT_MONTHS[utc.getUTCMonth()]} ${utc.getUTCFullYear()}`;
}

/** Deterministic IST (`+05:30`) date/time formatting for ISO timestamps across UTC SSR and client TZs. */
export function formatIstTimestamp(
  iso: string | null | undefined,
  options?: {
    includeDate?: boolean;
    includeYear?: boolean;
    includeTime?: boolean;
    includeSeconds?: boolean;
  }
): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;

  const includeDate = options?.includeDate ?? true;
  const includeYear = options?.includeYear ?? true;
  const includeTime = options?.includeTime ?? true;
  const includeSeconds = options?.includeSeconds ?? false;

  const ist = new Date(parsed.getTime() + IST_OFFSET_MS);
  const parts: string[] = [];

  if (includeDate) {
    const d = ist.getUTCDate();
    const m = SHORT_MONTHS[ist.getUTCMonth()];
    const y = ist.getUTCFullYear();
    parts.push(includeYear ? `${d} ${m} ${y}` : `${d} ${m}`);
  }

  if (includeTime) {
    const h24 = ist.getUTCHours();
    const suffix = h24 >= 12 ? "PM" : "AM";
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const min = String(ist.getUTCMinutes()).padStart(2, "0");
    const sec = includeSeconds
      ? `:${String(ist.getUTCSeconds()).padStart(2, "0")}`
      : "";
    parts.push(`${String(h12).padStart(2, "0")}:${min}${sec} ${suffix}`);
  }

  return parts.join(", ");
}
