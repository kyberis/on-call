"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";

import { recordAudit } from "../audit";
import { endSession, hashPassword, startSession, verifyPassword } from "../auth";
import { db } from "../db";
import { shiftMembers, users } from "../db/schema";
import { formString, isValidEmail, normalizeEmail } from "../validation";

export async function login(formData: FormData): Promise<void> {
  const email = normalizeEmail(formString(formData, "email"));
  const password = formString(formData, "password");

  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    redirect("/login?error=invalid");
  }
  if (user.status === "pending") {
    redirect("/login?error=pending");
  }

  await startSession(user.id);
  redirect("/");
}

export async function logout(): Promise<void> {
  await endSession();
  redirect("/login");
}

// Self-registration is only open to an email that has already been invited to a rotation.
// The account waits for an admin to approve it before login works.
export async function register(formData: FormData): Promise<void> {
  const email = normalizeEmail(formString(formData, "email"));
  const name = formString(formData, "name").trim();
  const password = formString(formData, "password");

  if (!isValidEmail(email) || !name || password.length < 8) {
    redirect("/register?error=invalid");
  }

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing) redirect("/register?error=exists");

  const [invite] = await db
    .select({ id: shiftMembers.id })
    .from(shiftMembers)
    .where(eq(shiftMembers.email, email))
    .limit(1);
  if (!invite) redirect("/register?error=no_invite");

  await db.insert(users).values({
    email,
    name,
    passwordHash: await hashPassword(password),
    role: "engineer",
    status: "pending",
  });
  await recordAudit(email, "user.registered", email, "Awaiting admin approval");

  redirect("/login?notice=registered");
}
