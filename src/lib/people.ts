import "server-only";

import { inArray } from "drizzle-orm";

import { db } from "./db";
import { users } from "./db/schema";

export type Person = { name: string; status: "active" | "pending" | "invited" };

// Looks up display names for a list of emails. Anyone without an account is "invited".
export async function loadPeople(emails: string[]): Promise<Map<string, Person>> {
  const map = new Map<string, Person>();
  for (const email of emails) map.set(email, { name: email, status: "invited" });
  if (emails.length === 0) return map;

  const rows = await db
    .select({ email: users.email, name: users.name, status: users.status })
    .from(users)
    .where(inArray(users.email, emails));
  for (const row of rows) map.set(row.email, { name: row.name, status: row.status });
  return map;
}

export function initials(text: string): string {
  const parts = text.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
}
