"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { recordAudit } from "../audit";
import { generatePassword, hashPassword, requireRole, type Role } from "../auth";
import { db } from "../db";
import { users } from "../db/schema";
import { clearFlashPassword, setFlashPassword } from "../flash";
import { formString, isValidEmail, normalizeEmail } from "../validation";

const ROLES: Role[] = ["admin", "engineer"];

function asRole(value: string): Role | null {
  return ROLES.includes(value as Role) ? (value as Role) : null;
}

export async function createUser(formData: FormData): Promise<void> {
  const admin = await requireRole(["admin"]);
  const email = normalizeEmail(formString(formData, "email"));
  const name = formString(formData, "name").trim();
  const role = asRole(formString(formData, "role"));

  if (!isValidEmail(email) || !name || !role) redirect("/users?error=invalid");

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing) redirect("/users?error=exists");

  const password = generatePassword();
  await db.insert(users).values({
    email,
    name,
    role,
    status: "active",
    passwordHash: await hashPassword(password),
  });
  await recordAudit(admin.email, "user.created", email, `Role: ${role}`);
  await setFlashPassword({ email, password });

  revalidatePath("/users");
  redirect("/users?notice=created");
}

export async function approveUser(formData: FormData): Promise<void> {
  const admin = await requireRole(["admin"]);
  const id = formString(formData, "id");
  const role = asRole(formString(formData, "role")) ?? "engineer";

  const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, id)).limit(1);
  if (user) {
    await db.update(users).set({ status: "active", role }).where(eq(users.id, id));
    await recordAudit(admin.email, "user.approved", user.email, `Role: ${role}`);
  }

  revalidatePath("/users");
  redirect("/users?notice=approved");
}

export async function rejectUser(formData: FormData): Promise<void> {
  const admin = await requireRole(["admin"]);
  const id = formString(formData, "id");

  const [user] = await db.select({ email: users.email, status: users.status }).from(users).where(eq(users.id, id)).limit(1);
  if (user && user.status === "pending") {
    await db.delete(users).where(eq(users.id, id));
    await recordAudit(admin.email, "user.rejected", user.email);
  }

  revalidatePath("/users");
  redirect("/users?notice=rejected");
}

export async function changeRole(formData: FormData): Promise<void> {
  const admin = await requireRole(["admin"]);
  const id = formString(formData, "id");
  const role = asRole(formString(formData, "role"));

  if (!role || id === admin.id) redirect("/users?error=self");

  const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, id)).limit(1);
  if (user) {
    await db.update(users).set({ role }).where(eq(users.id, id));
    await recordAudit(admin.email, "user.role_changed", user.email, `Role: ${role}`);
  }

  revalidatePath("/users");
  redirect("/users?notice=role_changed");
}

export async function resetPassword(formData: FormData): Promise<void> {
  const admin = await requireRole(["admin"]);
  const id = formString(formData, "id");

  const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, id)).limit(1);
  if (user) {
    const password = generatePassword();
    await db.update(users).set({ passwordHash: await hashPassword(password) }).where(eq(users.id, id));
    await recordAudit(admin.email, "user.password_reset", user.email);
    await setFlashPassword({ email: user.email, password });
  }

  revalidatePath("/users");
  redirect("/users?notice=password_reset");
}

export async function deleteUser(formData: FormData): Promise<void> {
  const admin = await requireRole(["admin"]);
  const id = formString(formData, "id");

  if (id === admin.id) redirect("/users?error=self");

  const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, id)).limit(1);
  if (user) {
    // Rotation membership is kept, so the person still appears in the schedule as "invited".
    await db.delete(users).where(eq(users.id, id));
    await recordAudit(admin.email, "user.deleted", user.email);
  }

  revalidatePath("/users");
  redirect("/users?notice=deleted");
}

export async function dismissFlashPassword(): Promise<void> {
  await requireRole(["admin"]);
  await clearFlashPassword();
  revalidatePath("/users");
}
