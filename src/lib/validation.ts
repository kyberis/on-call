const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value);
}

// Splits "a@x.com, b@x.com" or one-per-line input, keeping order and dropping duplicates.
export function parseEmailList(value: string): string[] {
  const seen = new Set<string>();
  for (const raw of value.split(/[\s,;]+/)) {
    const email = normalizeEmail(raw);
    if (email) seen.add(email);
  }
  return [...seen];
}

export function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}
