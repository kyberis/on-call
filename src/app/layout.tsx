import type { Metadata } from "next";
import { Instrument_Sans, Plus_Jakarta_Sans } from "next/font/google";
import Link from "next/link";

import { getCurrentUser } from "@/lib/auth";
import { logout } from "@/lib/actions/auth";

import "./globals.css";

const heading = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-plus-jakarta", weight: ["500", "600", "700"] });
const body = Instrument_Sans({ subsets: ["latin"], variable: "--font-instrument" });

export const metadata: Metadata = {
  title: "On-call",
  description: "On-call rotations and schedules",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await getCurrentUser();

  return (
    <html lang="en" className={`${heading.variable} ${body.variable}`}>
      <body>
        {user ? (
          <header className="topbar">
            <Link href="/" className="brand">
              On-call
            </Link>
            <nav>
              <Link href="/">Who is on call</Link>
              <Link href="/shifts">Shifts</Link>
              {user.role === "admin" && <Link href="/users">Users</Link>}
              {user.role === "admin" && <Link href="/audit">Audit log</Link>}
            </nav>
            <div className="who">
              <Link href="/account" style={{ color: "#d9d2ea" }}>
                {user.name}
              </Link>
              <span className="badge badge-muted" style={{ background: "transparent", color: "#d9d2ea", borderColor: "#5b4a7d" }}>
                {user.role}
              </span>
              <form action={logout}>
                <button className="btn btn-small" type="submit" style={{ background: "transparent", color: "#fff", borderColor: "#5b4a7d" }}>
                  Log out
                </button>
              </form>
            </div>
          </header>
        ) : null}
        {children}
      </body>
    </html>
  );
}
