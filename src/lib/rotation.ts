// Pure scheduling logic, no database access, so it can be unit tested.
import { DateTime } from "luxon";

import { HANDOFF_HOUR, HANDOFF_WEEKDAY, TIMEZONE } from "./config";

// Times are epoch milliseconds.
export type Slot = { email: string; startsAt: number; endsAt: number };
export type Override = { id: string; email: string; startsAt: number; endsAt: number; createdAt: number };
export type Segment = { email: string; startsAt: number; endsAt: number; overrideId: string | null };

// The first handoff boundary strictly after `ms`, in the company timezone.
export function nextHandoff(ms: number): number {
  let t = DateTime.fromMillis(ms, { zone: TIMEZONE }).set({
    weekday: HANDOFF_WEEKDAY,
    hour: HANDOFF_HOUR,
    minute: 0,
    second: 0,
    millisecond: 0,
  });
  if (t.toMillis() <= ms) t = t.plus({ weeks: 1 });
  return t.toMillis();
}

// Works out which slots to (re)generate. Slots that already started are kept, so the
// person currently on call keeps their period. Everything from `from` onward is replaced.
// Next up is the member after whoever held the last kept slot.
export function planSlots(
  existing: Slot[],
  emails: string[],
  now: number,
  until: number,
): { from: number; slots: Slot[] } {
  const started = existing.filter((s) => s.startsAt <= now).sort((a, b) => a.startsAt - b.startsAt);
  const last = started.at(-1);

  const from = last && last.endsAt > now ? last.endsAt : now;
  if (emails.length === 0) return { from, slots: [] };

  const lastIndex = last ? emails.indexOf(last.email) : -1;
  let index = lastIndex >= 0 ? (lastIndex + 1) % emails.length : 0;

  const slots: Slot[] = [];
  let startsAt = from;
  while (startsAt < until) {
    const endsAt = nextHandoff(startsAt);
    slots.push({ email: emails[index], startsAt, endsAt });
    startsAt = endsAt;
    index = (index + 1) % emails.length;
  }
  return { from, slots };
}

// Applies overrides on top of the base rotation for [from, until).
// Returns contiguous segments, merging neighbours with the same person.
export function effectiveSchedule(slots: Slot[], overrides: Override[], from: number, until: number): Segment[] {
  const points = new Set<number>([from, until]);
  for (const s of slots) {
    points.add(s.startsAt);
    points.add(s.endsAt);
  }
  for (const o of overrides) {
    points.add(o.startsAt);
    points.add(o.endsAt);
  }
  const bounds = [...points].filter((p) => p >= from && p <= until).sort((a, b) => a - b);

  const segments: Segment[] = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const a = bounds[i];
    const b = bounds[i + 1];

    const override = overrides
      .filter((o) => o.startsAt <= a && o.endsAt >= b)
      .sort((x, y) => y.createdAt - x.createdAt)[0];
    const slot = slots.find((s) => s.startsAt <= a && s.endsAt >= b);

    const segment = override
      ? { email: override.email, startsAt: a, endsAt: b, overrideId: override.id }
      : slot
        ? { email: slot.email, startsAt: a, endsAt: b, overrideId: null }
        : null;
    if (!segment) continue;

    const previous = segments.at(-1);
    if (previous && previous.endsAt === a && previous.email === segment.email && previous.overrideId === segment.overrideId) {
      previous.endsAt = b;
    } else {
      segments.push(segment);
    }
  }
  return segments;
}
