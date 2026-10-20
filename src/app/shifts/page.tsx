import Link from "next/link";

import { requestTime } from "@/lib/clock";

import { createShift } from "@/lib/actions/shifts";
import { canManageSchedules, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { shiftMembers, shifts } from "@/lib/db/schema";
import { ensureUpcomingSlots, loadSchedule } from "@/lib/schedule";
import { loadPeople } from "@/lib/people";
import { Alert } from "@/components/Alert";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export default async function ShiftsPage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  const user = await requireUser();
  const params = await searchParams;
  const now = requestTime();

  const allShifts = await db.select().from(shifts).orderBy(shifts.name);
  const memberRows = await db.select({ shiftId: shiftMembers.shiftId }).from(shiftMembers);
  const counts = new Map<string, number>();
  for (const row of memberRows) counts.set(row.shiftId, (counts.get(row.shiftId) ?? 0) + 1);

  const rows = await Promise.all(
    allShifts.map(async (shift) => {
      await ensureUpcomingSlots(shift.id, now);
      const [current] = await loadSchedule(shift.id, now, now + WEEK_MS);
      const people = current ? await loadPeople([current.email]) : new Map();
      return { shift, members: counts.get(shift.id) ?? 0, currentName: current ? people.get(current.email)?.name ?? current.email : null };
    }),
  );

  return (
    <main className="page">
      <div className="page-header">
        <h1>Shifts</h1>
      </div>
      <Alert error={params.error} notice={params.notice} />

      <div className="card table-wrap" style={{ marginBottom: 16 }}>
        {rows.length === 0 ? (
          <div className="empty">No shifts yet.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Members</th>
                <th>On call now</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ shift, members, currentName }) => (
                <tr key={shift.id}>
                  <td>
                    <Link href={`/shifts/${shift.id}`}>{shift.name}</Link>
                  </td>
                  <td>{members}</td>
                  <td>{currentName ?? <span className="hint">No one</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {canManageSchedules(user) && (
        <div className="card">
          <h2>New shift</h2>
          <form action={createShift}>
            <div className="field">
              <label htmlFor="name">Shift name</label>
              <input id="name" name="name" required placeholder="Platform primary" />
            </div>
            <div className="field">
              <label htmlFor="members">Members, in rotation order</label>
              <textarea id="members" name="members" placeholder={"ana@company.com\nbo@company.com\ncam@company.com"} />
              <div className="hint">One email per line, or separated by commas. Emails without an account are invited and link up when they register and are approved.</div>
            </div>
            <button className="btn btn-primary" type="submit">
              Create shift
            </button>
          </form>
        </div>
      )}
    </main>
  );
}
