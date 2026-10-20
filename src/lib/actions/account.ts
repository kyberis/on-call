"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";

import { recordAudit } from "../audit";
import { hashPassword, requireUser, verifyPassword } from "../auth";
import { db } from "../db";
import { users } from "../db/schema";
import { formString } from "../validation";

export async function changePassword(formData: FormData): Promise<void> {
  const current = await requireUser();
  const currentPassword = formString(formData, "current_password");
  const newPassword = formString(formData, "new_password");
  const confirm = formString(formData, "confirm_password");

  if (newPassword.length < 8) redirect("/account?error=too_short");
  if (newPassword !== confirm) redirect("/account?error=mismatch");

  const [user] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, current.id)).limit(1);
  if (!user || !(await verifyPassword(currentPassword, user.passwordHash))) {
    redirect("/account?error=wrong_password");
  }

  await db.update(users).set({ passwordHash: await hashPassword(newPassword) }).where(eq(users.id, current.id));
  await recordAudit(current.email, "user.password_changed", current.email);

  redirect("/account?notice=changed");
}
