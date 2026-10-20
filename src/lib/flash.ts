import "server-only";

import { cookies } from "next/headers";

import { secureCookies } from "./auth";

// Carries a freshly generated password from the action that made it to the page that
// shows it. It is httpOnly, expires in two minutes, and is cleared when dismissed.
export const FLASH_COOKIE = "oncall_flash_password";

export type FlashPassword = { email: string; password: string };

export async function setFlashPassword(value: FlashPassword): Promise<void> {
  const store = await cookies();
  store.set(FLASH_COOKIE, Buffer.from(JSON.stringify(value)).toString("base64url"), {
    httpOnly: true,
    sameSite: "strict",
    secure: secureCookies(),
    path: "/",
    maxAge: 120,
  });
}

export async function readFlashPassword(): Promise<FlashPassword | null> {
  const store = await cookies();
  const raw = store.get(FLASH_COOKIE)?.value;
  if (!raw) return null;
  try {
    return JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as FlashPassword;
  } catch {
    return null;
  }
}

export async function clearFlashPassword(): Promise<void> {
  const store = await cookies();
  store.delete(FLASH_COOKIE);
}
