import { message } from "@/lib/messages";

export function Alert({ error, notice }: { error?: string; notice?: string }) {
  const found = error ? message(error) : notice ? message(notice) : undefined;
  if (!found) return null;
  return <div className={`alert ${found.kind === "error" ? "alert-error" : "alert-notice"}`}>{found.text}</div>;
}
