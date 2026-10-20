import "server-only";

import { and, asc, eq, gt, gte, inArray, lt, max } from "drizzle-orm";

import { HORIZON_WEEKS, REFILL_WEEKS } from "./config";
import { db } from "./db";
import { overrides, shiftMembers, shiftSlots, users } from "./db/schema";
import { effectiveSchedule, planSlots, type Override, type Segment, type Slot } from "./rotation";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

type Db = typeof db;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

// Regenerates future slots after a membership change. The person on call right now
// keeps their period. Only slots from the next handoff onward are replaced.
export async function rebuildSchedule(executor: Db | Tx, shiftId: string, now = Date.now()): Promise<void> {
  const members = await executor
    .select({ email: shiftMembers.email })
    .from(shiftMembers)
    .where(eq(shiftMembers.shiftId, shiftId))
    .orderBy(asc(shiftMembers.position));

  const existing = await executor
    .select({ email: shiftSlots.email, startsAt: shiftSlots.startsAt, endsAt: shiftSlots.endsAt })
    .from(shiftSlots)
    .where(eq(shiftSlots.shiftId, shiftId));

  const { from, slots } = planSlots(
    existing.map(toSlot),
    members.map((m) => m.email),
    now,
    now + HORIZON_WEEKS * WEEK_MS,
  );

  await executor
    .delete(shiftSlots)
    .where(and(eq(shiftSlots.shiftId, shiftId), gte(shiftSlots.startsAt, new Date(from))));

  if (slots.length > 0) {
    await executor.insert(shiftSlots).values(
      slots.map((s) => ({
        shiftId,
        email: s.email,
        startsAt: new Date(s.startsAt),
        endsAt: new Date(s.endsAt),
      })),
    );
  }
}

// Keeps the rotation planned ahead. Called when a shift is read, so schedules keep
// extending without a cron job.
export async function ensureUpcomingSlots(shiftId: string, now = Date.now()): Promise<void> {
  const [row] = await db
    .select({ latest: max(shiftSlots.endsAt) })
    .from(shiftSlots)
    .where(eq(shiftSlots.shiftId, shiftId));

  const latest = row?.latest ? new Date(row.latest).getTime() : 0;
  if (latest < now + REFILL_WEEKS * WEEK_MS) {
    await rebuildSchedule(db, shiftId, now);
  }
}

// Effective on-call segments in [from, until), with overrides applied.
export async function loadSchedule(shiftId: string, from: number, until: number): Promise<Segment[]> {
  const slotRows = await db
    .select({ email: shiftSlots.email, startsAt: shiftSlots.startsAt, endsAt: shiftSlots.endsAt })
    .from(shiftSlots)
    .where(and(eq(shiftSlots.shiftId, shiftId), lt(shiftSlots.startsAt, new Date(until)), gt(shiftSlots.endsAt, new Date(from))));

  const overrideRows = await db
    .select({
      id: overrides.id,
      email: overrides.email,
      startsAt: overrides.startsAt,
      endsAt: overrides.endsAt,
      createdAt: overrides.createdAt,
    })
    .from(overrides)
    .where(and(eq(overrides.shiftId, shiftId), lt(overrides.startsAt, new Date(until)), gt(overrides.endsAt, new Date(from))));

  const overrideList: Override[] = overrideRows.map((o) => ({
    id: o.id,
    email: o.email,
    startsAt: new Date(o.startsAt).getTime(),
    endsAt: new Date(o.endsAt).getTime(),
    createdAt: new Date(o.createdAt).getTime(),
  }));

  return effectiveSchedule(slotRows.map(toSlot), overrideList, from, until);
}

export async function loadMembers(shiftId: string) {
  const members = await db
    .select({ id: shiftMembers.id, email: shiftMembers.email, position: shiftMembers.position })
    .from(shiftMembers)
    .where(eq(shiftMembers.shiftId, shiftId))
    .orderBy(asc(shiftMembers.position));

  const emails = members.map((m) => m.email);
  const accounts = emails.length
    ? await db.select({ email: users.email, name: users.name, status: users.status }).from(users).where(inArray(users.email, emails))
    : [];
  const byEmail = new Map(accounts.map((a) => [a.email, a]));

  return members.map((m) => ({
    ...m,
    name: byEmail.get(m.email)?.name ?? null,
    // "invited" = in the rotation but has not registered yet.
    accountStatus: byEmail.get(m.email)?.status ?? "invited",
  }));
}

// Shared by the server actions and the page loaders.
export function toSlot(row: { email: string; startsAt: Date; endsAt: Date }): Slot {
  return { email: row.email, startsAt: new Date(row.startsAt).getTime(), endsAt: new Date(row.endsAt).getTime() };
}
