// Every date and time the dashboard prints comes from here, in Riyadh time, whatever the Admin's own
// zone: two Admins read the same thing, and the server and the browser render the same text.
// Insights is the one exception: it formats `generatedAt` in the zone the backend's reply names.
const TIME_ZONE = "Asia/Riyadh";
// Riyadh is UTC+3 all year, with no daylight saving.
const OFFSET = "+03:00";
const OFFSET_MS = 3 * 60 * 60 * 1000;

const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: TIME_ZONE });
const dateTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: TIME_ZONE,
});
const dateTime12h = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: TIME_ZONE,
});
const dateTimeSeconds = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: TIME_ZONE,
});

// A calendar day is not an instant. It is read and printed in UTC, so it stays the same day.
const day = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
const shortDay = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

// An instant as a Date, or null when it cannot be read. Each screen says what it shows then.
export function readInstant(value: Date | string): Date | null {
  const instant = new Date(value);
  return Number.isNaN(instant.getTime()) ? null : instant;
}

// The formatters of instants throw on an unreadable Date, as Intl does: see `readInstant`.

// "17 Dec 2026"
export function formatDate(instant: Date): string {
  return date.format(instant);
}

// "17 Dec 2026, 00:30"
export function formatDateTime(instant: Date): string {
  return dateTime.format(instant);
}

// "Dec 17, 2026, 12:30 AM"
export function formatDateTime12h(instant: Date): string {
  return dateTime12h.format(instant);
}

// "Dec 17, 2026, 12:30:05 AM"
export function formatDateTimeSeconds(instant: Date): string {
  return dateTimeSeconds.format(instant);
}

// "2026-12-17T00:30:00.000+03:00"
export function toRiyadhIso(instant: Date): string {
  return new Date(instant.getTime() + OFFSET_MS).toISOString().replace("Z", OFFSET);
}

// "17 Dec 2026" for a `YYYY-MM-DD` day, such as a Term end. An unreadable value is shown as it came.
export function formatCalendarDay(value: string): string {
  const parsed = readInstant(value);
  return parsed ? day.format(parsed) : value;
}

// "Sep 27" for a `YYYY-MM-DD` day, such as an Insights bucket.
export function formatShortCalendarDay(value: string): string {
  return shortDay.format(new Date(value));
}

// The first and last millisecond of the Riyadh day `YYYY-MM-DD`, as UTC instants. UTC form, so no
// `+` sign has to survive a query string.
export function riyadhDayStart(value: string): string {
  return new Date(`${value}T00:00:00.000${OFFSET}`).toISOString();
}

export function riyadhDayEnd(value: string): string {
  return new Date(`${value}T23:59:59.999${OFFSET}`).toISOString();
}

// A Riyadh wall-clock time for a `datetime-local` input: "2026-12-17T00:30". The seconds are dropped.
export function toRiyadhInput(instant: Date): string {
  return toRiyadhIso(instant).slice(0, 16);
}

// The instant a `datetime-local` value ("2026-12-17T00:30") names when read as Riyadh time, as an ISO
// string in UTC; null when the text is not such a value.
export function fromRiyadhInput(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const instant = new Date(`${value}:00.000${OFFSET}`);
  return Number.isNaN(instant.getTime()) ? null : instant.toISOString();
}
