import Link from "next/link";

import { requestTime } from "@/lib/clock";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { shifts } from "@/lib/db/schema";
import { formatDateTime } from "@/lib/format";
import { loadPeople, initials } from "@/lib/people";
import { ensureUpcomingSlots, loadSchedule } from "@/lib/schedule";
import { Alert } from "@/components/Alert";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireUser();
  const params = await searchParams;
  const now = requestTime();

  const allShifts = await db.select().from(shifts).orderBy(shifts.name);
  const cards = await Promise.all(
    allShifts.map(async (shift) => {
      await ensureUpcomingSlots(shift.id, now);
      const segments = await loadSchedule(shift.id, now, now + 2 * WEEK_MS);
      const people = await loadPeople(segments.map((s) => s.email));
      return { shift, current: segments[0], next: segments[1], people };
    }),
  );

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1>Who is on call</h1>
          <div className="hint">Times shown in the company timezone.</div>
        </div>
      </div>
      <Alert error={params.error} />

      {cards.length === 0 ? (
        <div className="card empty">
          No shifts yet. <Link href="/shifts">Create a shift</Link> to start a rotation.
        </div>
      ) : (
        <div className="grid-2">
          {cards.map(({ shift, current, next, people }) => {
            const who = current ? people.get(current.email) : undefined;
            const nextWho = next ? people.get(next.email) : undefined;
            return (
              <div className="card" key={shift.id}>
                <div className="card-title">
                  <h2>
                    <Link href={`/shifts/${shift.id}`}>{shift.name}</Link>
                  </h2>
                </div>
                {current ? (
                  <div className="oncall-now">
                    <div className="avatar">{initials(who?.name ?? current.email)}</div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, color: "var(--heading)" }}>{who?.name ?? current.email}</div>
                      <div className="hint">
                        On call until {formatDateTime(current.endsAt)}
                        {current.overrideId && <span className="badge badge-override" style={{ marginLeft: 8 }}>Override</span>}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="empty">No one is on call.</div>
                )}
                {next && (
                  <div className="hint" style={{ marginTop: 8 }}>
                    Next: {nextWho?.name ?? next.email} from {formatDateTime(next.startsAt)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
