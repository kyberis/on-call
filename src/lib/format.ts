import { DateTime } from "luxon";

import { TIMEZONE } from "./config";

export function formatDateTime(ms: number): string {
  return DateTime.fromMillis(ms, { zone: TIMEZONE }).toFormat("ccc d LLL, HH:mm");
}

export function formatRange(startMs: number, endMs: number): string {
  return `${formatDateTime(startMs)} – ${formatDateTime(endMs)}`;
}

// For <input type="datetime-local">, which has no timezone. The value is read as company time.
export function toLocalInputValue(ms: number): string {
  return DateTime.fromMillis(ms, { zone: TIMEZONE }).toFormat("yyyy-LL-dd'T'HH:mm");
}

export function parseLocalInput(value: string): number | null {
  const parsed = DateTime.fromFormat(value, "yyyy-LL-dd'T'HH:mm", { zone: TIMEZONE });
  return parsed.isValid ? parsed.toMillis() : null;
}

export function timezoneLabel(): string {
  return TIMEZONE;
}

export function formatDay(ms: number): string {
  return DateTime.fromMillis(ms, { zone: TIMEZONE }).toFormat("ccc d LLL yyyy");
}
