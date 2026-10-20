import assert from "node:assert/strict";
import { test } from "node:test";

import { DateTime } from "luxon";

import { TIMEZONE } from "./config";
import { handoffTicks, percentAt } from "./timeline";

const at = (iso: string) => DateTime.fromISO(iso, { zone: TIMEZONE }).toMillis();

test("percentAt maps the ends of the range to 0 and 100", () => {
  const from = at("2026-10-20T00:00");
  const until = at("2026-10-27T00:00");
  assert.equal(percentAt(from, from, until), 0);
  assert.equal(percentAt(until, from, until), 100);
});

test("handoffTicks lists each Monday 09:00 inside a two-week window", () => {
  const from = at("2026-10-20T15:00");
  const until = at("2026-11-03T15:00");
  assert.deepEqual(handoffTicks(from, until), [at("2026-10-26T09:00"), at("2026-11-02T09:00")]);
});

test("handoffTicks includes the boundary when the window starts exactly on one", () => {
  const from = at("2026-10-26T09:00");
  assert.deepEqual(handoffTicks(from, at("2026-11-02T10:00")), [at("2026-10-26T09:00"), at("2026-11-02T09:00")]);
});
