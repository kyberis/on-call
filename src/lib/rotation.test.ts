import assert from "node:assert/strict";
import { test } from "node:test";

import { DateTime } from "luxon";

import { TIMEZONE } from "./config";
import { effectiveSchedule, nextHandoff, planSlots, type Slot } from "./rotation";

const at = (iso: string) => DateTime.fromISO(iso, { zone: TIMEZONE }).toMillis();
const WEEK = 7 * 24 * 60 * 60 * 1000;

test("nextHandoff returns the next Monday 09:00 strictly after the given time", () => {
  // 2026-10-20 is a Tuesday.
  assert.equal(nextHandoff(at("2026-10-20T15:00")), at("2026-10-26T09:00"));
  assert.equal(nextHandoff(at("2026-10-26T09:00")), at("2026-11-02T09:00"));
  assert.equal(nextHandoff(at("2026-10-26T08:59")), at("2026-10-26T09:00"));
});

test("a new shift starts with the first member now, and rotates in order each week", () => {
  const now = at("2026-10-20T15:00");
  const { from, slots } = planSlots([], ["a@x.com", "b@x.com", "c@x.com"], now, now + 4 * WEEK);
  assert.equal(from, now);
  assert.deepEqual(
    slots.slice(0, 4).map((s) => s.email),
    ["a@x.com", "b@x.com", "c@x.com", "a@x.com"],
  );
  assert.equal(slots[0].endsAt, at("2026-10-26T09:00"));
});

test("adding a member at the end keeps the current on-call and reshuffles the remaining slots", () => {
  const now = at("2026-10-21T10:00");
  const before = planSlots([], ["a@x.com", "b@x.com"], now, now + 4 * WEEK).slots;

  // The first slot is current; the second is future and should be replaced.
  const existing: Slot[] = before;
  const { from, slots } = planSlots(existing, ["a@x.com", "b@x.com", "new@x.com"], now, now + 4 * WEEK);

  const kept = existing.filter((s) => s.startsAt < from);
  assert.equal(kept.length, 1);
  assert.equal(kept[0].email, "a@x.com");
  assert.equal(from, kept[0].endsAt);
  assert.deepEqual(
    slots.map((s) => s.email),
    ["b@x.com", "new@x.com", "a@x.com", "b@x.com"],
  );
});

test("effectiveSchedule applies the newest overlapping override on top of the rotation", () => {
  const now = at("2026-10-20T15:00");
  const base = planSlots([], ["a@x.com", "b@x.com"], now, now + 4 * WEEK).slots;
  const overrides = [
    {
      id: "old",
      email: "b@x.com",
      startsAt: at("2026-10-27T09:00"),
      endsAt: at("2026-10-28T09:00"),
      createdAt: 1,
    },
    {
      id: "new",
      email: "a@x.com",
      startsAt: at("2026-10-27T12:00"),
      endsAt: at("2026-10-27T18:00"),
      createdAt: 2,
    },
  ];
  const segments = effectiveSchedule(base, overrides, now, now + 2 * WEEK);
  const summary = segments.map((s) => `${s.email}|${s.overrideId ?? "-"}`);
  assert.deepEqual(summary, [
    "a@x.com|-", // Tue 15:00 until the first handoff
    "b@x.com|-", // base slot, until the first override starts
    "b@x.com|old", // Tue 27 09:00 until the newer override takes over
    "a@x.com|new", // newer override wins where they overlap
    "b@x.com|old",
    "b@x.com|-", // back to the base rotation after the override ends
    "a@x.com|-",
  ]);
  assert.equal(segments.find((s) => s.overrideId === "new")?.startsAt, at("2026-10-27T12:00"));
  assert.equal(segments.find((s) => s.overrideId === "new")?.endsAt, at("2026-10-27T18:00"));
});
