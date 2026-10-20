// Company-wide scheduling rules. Every rotation hands off on the same weekly
// boundary, in one timezone.
export const TIMEZONE = process.env.ONCALL_TIMEZONE ?? "UTC";

// ISO weekday: 1 = Monday.
export const HANDOFF_WEEKDAY = 1;
export const HANDOFF_HOUR = 9;

// Slots are planned this far ahead, and topped up when fewer than
// REFILL_WEEKS remain.
export const HORIZON_WEEKS = 52;
export const REFILL_WEEKS = 8;

export const SESSION_COOKIE = "oncall_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;
