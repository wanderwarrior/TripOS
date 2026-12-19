import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(value: number) {
  if (!Number.isFinite(value)) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

/**
 * tripOS agencies work in India time. Dates are always shown as the calendar
 * day in IST — on the server (which runs in UTC) and in the browser alike —
 * so a trip, invoice or payment never shows the day before on one screen and
 * the right day on another. See also src/instrumentation.ts.
 */
export const APP_TIME_ZONE = "Asia/Kolkata";

export function formatDate(d: Date | string | null | undefined) {
  if (!d) return "";
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: APP_TIME_ZONE,
  });
}

/** "YYYY-MM-DD" for an <input type="date">: the calendar day in India time. */
export function toDateInputValue(d: Date | string | number = new Date()) {
  const date = d instanceof Date ? d : new Date(d);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function addDays(date: Date, days: number) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/**
 * Calendar-day difference between two dates, ignoring time-of-day.
 * `calendarDayDiff(2 Apr 23:00, 3 Apr 01:00)` === 1, not 0.
 * Both dates are read in the local frame — correct for an operator
 * picking dates in their own timezone.
 */
export function calendarDayDiff(
  from: Date | string,
  to: Date | string
): number {
  const a = typeof from === "string" ? new Date(from) : from;
  const b = typeof to === "string" ? new Date(to) : to;
  const aMid = new Date(a.getFullYear(), a.getMonth(), a.getDate());
  const bMid = new Date(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((bMid.getTime() - aMid.getTime()) / 86_400_000);
}

/**
 * Which itinerary day a dated event falls on, given the trip's start date.
 * Day 1 is the start date itself. Returns null when there's no start date
 * (the caller then keeps a manual day number). The result is NOT clamped —
 * callers clamp to the trip's day count and surface out-of-range warnings.
 */
export function dayNumberForDate(
  eventDate: Date | string | null | undefined,
  tripStartDate: Date | string | null | undefined
): number | null {
  if (!eventDate || !tripStartDate) return null;
  return calendarDayDiff(tripStartDate, eventDate) + 1;
}

/** Up to two initials for a monogram, e.g. "Coral Coast Holidays" → "CC". */
/**
 * Starting invoice prefix for a new agency, from its initials
 * ("Harbour Lights Travel" → "HLT"). The owner can change it before the
 * first invoice is issued.
 */
export function suggestInvoicePrefix(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w));
  const letters = words.slice(0, 3).map((w) => w.match(/[A-Za-z0-9]/)![0]).join("");
  return letters.length >= 2 ? letters.toUpperCase() : "INV";
}

export function monogram(name: string): string {
  const words = name.trim().split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w));
  const letters = words.slice(0, 2).map((w) => w.match(/[A-Za-z0-9]/)![0]);
  return letters.join("").toUpperCase() || "·";
}
