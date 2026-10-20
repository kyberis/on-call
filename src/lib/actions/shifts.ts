"use server";

import { and, asc, eq, gt, inArray, max } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { recordAudit } from "../audit";
import { requireRole } from "../auth";
import { db } from "../db";
import { overrides, shiftMembers, shifts } from "../db/schema";
import { parseLocalInput } from "../format";
import { rebuildSchedule } from "../schedule";
import { formString, isValidEmail, normalizeEmail, parseEmailList } from "../validation";

const MANAGERS = ["admin", "engineer"] as const;
// Forms are minute-precision and submitted a little after they were rendered.
const ONE_MINUTE = 60 * 1000;

// One rotation per person, so an email already in another shift is rejected.
async function emailsInOtherShift(emails: string[], shiftId?: string): Promise<string[]> {
  if (emails.length === 0) return [];
  const rows = await db
    .select({ email: shiftMembers.email, shiftId: shiftMembers.shiftId })
    .from(shiftMembers)
    .where(inArray(shiftMembers.email, emails));
  return rows.filter((r) => r.shiftId !== shiftId).map((r) => r.email);
}

export async function createShift(formData: FormData): Promise<void> {
  const actor = await requireRole([...MANAGERS]);
  const name = formString(formData, "name").trim();
  const emails = parseEmailList(formString(formData, "members"));

  if (!name) redirect("/shifts?error=name");
  if (emails.some((e) => !isValidEmail(e))) redirect("/shifts?error=invalid_email");
  if ((await emailsInOtherShift(emails)).length > 0) redirect("/shifts?error=in_other_shift");

  const shiftId = await db.transaction(async (tx) => {
    const [shift] = await tx.insert(shifts).values({ name }).returning({ id: shifts.id });
    if (emails.length > 0) {
      await tx.insert(shiftMembers).values(emails.map((email, position) => ({ shiftId: shift.id, email, position })));
    }
    await rebuildSchedule(tx, shift.id);
    return shift.id;
  });

  await recordAudit(actor.email, "shift.created", name, `Members: ${emails.join(", ") || "none"}`);
  revalidatePath("/shifts");
  redirect(`/shifts/${shiftId}?notice=created`);
}

export async function addMember(formData: FormData): Promise<void> {
  const actor = await requireRole([...MANAGERS]);
  const shiftId = formString(formData, "shift_id");
  const email = normalizeEmail(formString(formData, "email"));

  if (!isValidEmail(email)) redirect(`/shifts/${shiftId}?error=invalid_email`);
  if ((await emailsInOtherShift([email], shiftId)).length > 0) redirect(`/shifts/${shiftId}?error=in_other_shift`);

  await db.transaction(async (tx) => {
    const [row] = await tx
      .select({ position: max(shiftMembers.position) })
      .from(shiftMembers)
      .where(eq(shiftMembers.shiftId, shiftId));
    const position = row?.position === null || row?.position === undefined ? 0 : row.position + 1;

    await tx.insert(shiftMembers).values({ shiftId, email, position });
    // New people join at the end of the cycle. Current on-call keeps their period.
    await rebuildSchedule(tx, shiftId);
  });

  await recordAudit(actor.email, "shift.member_added", email, `Shift: ${shiftId}`);
  revalidatePath(`/shifts/${shiftId}`);
  redirect(`/shifts/${shiftId}?notice=member_added`);
}

export async function removeMember(formData: FormData): Promise<void> {
  const actor = await requireRole([...MANAGERS]);
  const shiftId = formString(formData, "shift_id");
  const memberId = formString(formData, "member_id");

  const [member] = await db
    .select({ email: shiftMembers.email })
    .from(shiftMembers)
    .where(and(eq(shiftMembers.id, memberId), eq(shiftMembers.shiftId, shiftId)))
    .limit(1);
  if (!member) redirect(`/shifts/${shiftId}`);

  await db.transaction(async (tx) => {
    await tx.delete(shiftMembers).where(eq(shiftMembers.id, memberId));
    // Future overrides for someone no longer in the rotation are dropped.
    await tx
      .delete(overrides)
      .where(and(eq(overrides.shiftId, shiftId), eq(overrides.email, member.email), gt(overrides.startsAt, new Date())));
    await rebuildSchedule(tx, shiftId);
  });

  await recordAudit(actor.email, "shift.member_removed", member.email, `Shift: ${shiftId}`);
  revalidatePath(`/shifts/${shiftId}`);
  redirect(`/shifts/${shiftId}?notice=member_removed`);
}

export async function createOverride(formData: FormData): Promise<void> {
  const actor = await requireRole([...MANAGERS]);
  const shiftId = formString(formData, "shift_id");
  const email = normalizeEmail(formString(formData, "email"));
  const startsAt = parseLocalInput(formString(formData, "starts_at"));
  const endsAt = parseLocalInput(formString(formData, "ends_at"));
  const now = Date.now();

  if (startsAt === null || endsAt === null) redirect(`/shifts/${shiftId}?error=invalid_time`);
  if (startsAt < now - ONE_MINUTE) redirect(`/shifts/${shiftId}?error=past`);
  if (endsAt <= startsAt) redirect(`/shifts/${shiftId}?error=end_before_start`);

  const [member] = await db
    .select({ id: shiftMembers.id })
    .from(shiftMembers)
    .where(and(eq(shiftMembers.shiftId, shiftId), eq(shiftMembers.email, email)))
    .limit(1);
  if (!member) redirect(`/shifts/${shiftId}?error=not_member`);

  await db.insert(overrides).values({
    shiftId,
    email,
    startsAt: new Date(startsAt),
    endsAt: new Date(endsAt),
    createdByEmail: actor.email,
  });
  await recordAudit(actor.email, "override.created", email, `Shift: ${shiftId}`);
  revalidatePath(`/shifts/${shiftId}`);
  redirect(`/shifts/${shiftId}?notice=override_created`);
}

// Only overrides that have not ended can be cancelled. Past ones are history.
export async function deleteOverride(formData: FormData): Promise<void> {
  const actor = await requireRole([...MANAGERS]);
  const shiftId = formString(formData, "shift_id");
  const overrideId = formString(formData, "override_id");

  const [row] = await db
    .select({ email: overrides.email, endsAt: overrides.endsAt })
    .from(overrides)
    .where(and(eq(overrides.id, overrideId), eq(overrides.shiftId, shiftId)))
    .limit(1);

  if (row && new Date(row.endsAt).getTime() > Date.now()) {
    await db.delete(overrides).where(eq(overrides.id, overrideId));
    await recordAudit(actor.email, "override.deleted", row.email, `Shift: ${shiftId}`);
  }

  revalidatePath(`/shifts/${shiftId}`);
  redirect(`/shifts/${shiftId}?notice=override_deleted`);
}

export async function deleteShift(formData: FormData): Promise<void> {
  const actor = await requireRole(["admin"]);
  const shiftId = formString(formData, "shift_id");

  const [shift] = await db.select({ name: shifts.name }).from(shifts).where(eq(shifts.id, shiftId)).limit(1);
  if (shift) {
    await db.delete(shifts).where(eq(shifts.id, shiftId));
    await recordAudit(actor.email, "shift.deleted", shift.name);
  }

  revalidatePath("/shifts");
  redirect("/shifts?notice=deleted");
}

// Edits a future or in-progress override. A period that has already started keeps its start time.
export async function updateOverride(formData: FormData): Promise<void> {
  const actor = await requireRole([...MANAGERS]);
  const shiftId = formString(formData, "shift_id");
  const overrideId = formString(formData, "override_id");
  const email = normalizeEmail(formString(formData, "email"));
  const endsAt = parseLocalInput(formString(formData, "ends_at"));
  const now = Date.now();

  const [existing] = await db
    .select({ startsAt: overrides.startsAt, endsAt: overrides.endsAt })
    .from(overrides)
    .where(and(eq(overrides.id, overrideId), eq(overrides.shiftId, shiftId)))
    .limit(1);
  if (!existing) redirect(`/shifts/${shiftId}`);
  if (existing.endsAt.getTime() <= now) redirect(`/shifts/${shiftId}?error=ended`);

  const alreadyStarted = existing.startsAt.getTime() <= now;
  const startsAt = alreadyStarted ? existing.startsAt.getTime() : parseLocalInput(formString(formData, "starts_at"));

  if (endsAt === null || startsAt === null) redirect(`/shifts/${shiftId}?error=invalid_time`);
  if (!alreadyStarted && startsAt < now - ONE_MINUTE) redirect(`/shifts/${shiftId}?error=past`);
  if (endsAt <= startsAt || endsAt <= now) redirect(`/shifts/${shiftId}?error=end_before_start`);

  const [member] = await db
    .select({ id: shiftMembers.id })
    .from(shiftMembers)
    .where(and(eq(shiftMembers.shiftId, shiftId), eq(shiftMembers.email, email)))
    .limit(1);
  if (!member) redirect(`/shifts/${shiftId}?error=not_member`);

  await db
    .update(overrides)
    .set({ email, startsAt: new Date(startsAt), endsAt: new Date(endsAt) })
    .where(eq(overrides.id, overrideId));
  await recordAudit(actor.email, "override.updated", email, `Shift: ${shiftId}`);

  revalidatePath(`/shifts/${shiftId}`);
  redirect(`/shifts/${shiftId}?notice=override_updated`);
}

// Swaps a member with the one above or below, then rebuilds upcoming slots.
// The current on-call keeps their period.
export async function moveMember(formData: FormData): Promise<void> {
  const actor = await requireRole([...MANAGERS]);
  const shiftId = formString(formData, "shift_id");
  const memberId = formString(formData, "member_id");
  const direction = formString(formData, "direction") === "up" ? -1 : 1;

  await db.transaction(async (tx) => {
    const rows = await tx
      .select({ id: shiftMembers.id, email: shiftMembers.email, position: shiftMembers.position })
      .from(shiftMembers)
      .where(eq(shiftMembers.shiftId, shiftId))
      .orderBy(asc(shiftMembers.position));

    const index = rows.findIndex((r) => r.id === memberId);
    const target = rows[index + direction];
    if (index < 0 || !target) return;

    const moving = rows[index];
    // Park one row on a temporary position so the unique (shift, position) index holds.
    await tx.update(shiftMembers).set({ position: -1 }).where(eq(shiftMembers.id, moving.id));
    await tx.update(shiftMembers).set({ position: moving.position }).where(eq(shiftMembers.id, target.id));
    await tx.update(shiftMembers).set({ position: target.position }).where(eq(shiftMembers.id, moving.id));
    await rebuildSchedule(tx, shiftId);
    await recordAudit(actor.email, "shift.member_moved", moving.email, `${direction < 0 ? "Up" : "Down"} in shift ${shiftId}`);
  });

  revalidatePath(`/shifts/${shiftId}`);
  redirect(`/shifts/${shiftId}?notice=member_moved`);
}
