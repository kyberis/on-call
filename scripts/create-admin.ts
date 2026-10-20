// Creates the first admin, or resets an existing admin's password.
// Usage: npm run admin:create -- you@company.com "Your Name"
import { randomInt } from "node:crypto";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";

import { db } from "../src/lib/db";
import { users } from "../src/lib/db/schema";

const ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

async function main() {
  const [email, ...nameParts] = process.argv.slice(2);
  const name = nameParts.join(" ").trim();
  if (!email || !name) {
    console.error('Usage: npm run admin:create -- you@company.com "Your Name"');
    process.exit(1);
  }

  const password = Array.from({ length: 16 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  const passwordHash = await bcrypt.hash(password, 12);
  const normalized = email.trim().toLowerCase();

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, normalized)).limit(1);
  if (existing) {
    await db.update(users).set({ role: "admin", status: "active", passwordHash }).where(eq(users.id, existing.id));
    console.log(`Updated ${normalized} to admin with a new password.`);
  } else {
    await db.insert(users).values({ email: normalized, name, role: "admin", status: "active", passwordHash });
    console.log(`Created admin ${normalized}.`);
  }
  console.log(`Password: ${password}`);
  console.log("Save it now. It will not be shown again.");
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
