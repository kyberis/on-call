import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";

import { Timeline, type TimelineRow } from "@/components/Timeline";
import { Alert } from "@/components/Alert";
import { addMember, createOverride, deleteOverride, deleteShift, moveMember, removeMember, updateOverride } from "@/lib/actions/shifts";
import { canManageSchedules, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { overrides, shifts } from "@/lib/db/schema";
import { formatDateTime, formatDay, formatRange, timezoneLabel, toLocalInputValue } from "@/lib/format";
import { requestTime } from "@/lib/clock";
import { initials, loadPeople } from "@/lib/people";
import { ensureUpcomingSlots, loadMembers, loadSchedule } from "@/lib/schedule";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f-]{36}$/i;
const RANGES = { "1w": 1, "2w": 2, "4w": 4 } as const;
type RangeKey = keyof typeof RANGES;

type Query = {
  error?: string;
  notice?: string;
  range?: string;
  start?: string;
  end?: string;
  email?: string;
  ov?: string;
  view?: string;
  at?: string;
};

export default async function ShiftPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  const user = await requireUser();
  const { id } = await params;
  const query = await searchParams;
  if (!UUID.test(id)) notFound();

  const [shift] = await db.select().from(shifts).where(eq(shifts.id, id)).limit(1);
  if (!shift) notFound();

  const now = requestTime();
  const canManage = canManageSchedules(user);
  await ensureUpcomingSlots(shift.id, now);

  const maximized = query.view === "max";
  const rangeKey: RangeKey = query.range && query.range in RANGES ? (query.range as RangeKey) : "2w";
  // `at` is the start of the visible window. Without it, the window starts now.
  const anchor = query.at && Number.isFinite(Number(query.at)) ? Number(query.at) : now;
  const step = RANGES[rangeKey] * WEEK_MS;
  const from = anchor;
  const until = anchor + step;

  const scheduleHref = (opts: { range?: RangeKey; at?: number | null; max?: boolean } = {}) => {
    const qs = new URLSearchParams();
    if (opts.max ?? maximized) qs.set("view", "max");
    qs.set("range", opts.range ?? rangeKey);
    const at = opts.at === undefined ? (query.at ? Number(query.at) : null) : opts.at;
    if (at !== null) qs.set("at", String(at));
    return `/shifts/${shift.id}?${qs.toString()}`;
  };

  const members = await loadMembers(shift.id);
  const people = await loadPeople(members.map((m) => m.email));
  const segments = await loadSchedule(shift.id, from, until);
  const currentSegment = (await loadSchedule(shift.id, now, now + 1))[0];

  const rows: TimelineRow[] = members.map((m, index) => ({
    email: m.email,
    name: people.get(m.email)?.name ?? m.email,
    colorIndex: index,
  }));

  // Clicking a block reopens this page with the block selected, so the edit panel shows it.
  const hrefFor = (s: { startsAt: number; endsAt: number; email: string; overrideId: string | null }) => {
    const qs = new URLSearchParams({
      start: String(s.startsAt),
      end: String(s.endsAt),
      email: s.email,
      ov: s.overrideId ?? "",
    });
    return `${scheduleHref()}&${qs.toString()}#edit`;
  };

  const selectedStart = query.start ? Number(query.start) : NaN;
  const selectedEnd = query.end ? Number(query.end) : NaN;
  const selected =
    Number.isFinite(selectedStart) && Number.isFinite(selectedEnd) && query.email
      ? { startsAt: selectedStart, endsAt: selectedEnd, email: query.email, overrideId: query.ov || null }
      : null;
  const selectedIsStarted = selected ? selected.startsAt <= now : false;
  const selectedPassed = selected ? selected.endsAt <= now : false;
  const selectedName = selected ? people.get(selected.email)?.name ?? selected.email : "";

  const overrideRows = await db.select({ id: overrides.id, endsAt: overrides.endsAt }).from(overrides).where(eq(overrides.shiftId, shift.id));
  const liveOverrideIds = new Set(overrideRows.filter((o) => o.endsAt.getTime() > now).map((o) => o.id));

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <div className="hint">
            <Link href="/shifts">Shifts</Link> / {shift.name}
          </div>
          <h1>{shift.name}</h1>
          <div className="hint">Weekly handoff, Monday 09:00 {timezoneLabel()}</div>
        </div>
        {user.role === "admin" && (
          <form action={deleteShift}>
            <input type="hidden" name="shift_id" value={shift.id} />
            <button className="btn btn-danger" type="submit">
              Delete shift
            </button>
          </form>
        )}
      </div>
      <Alert error={query.error} notice={query.notice} />

      {(() => {
        const scheduleCard = (
          <div className="card">
            <div className="card-title">
              <h2>Schedule</h2>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <div className="range-toggle" role="tablist">
                  {(Object.keys(RANGES) as RangeKey[]).map((key) => (
                    <Link
                      key={key}
                      href={scheduleHref({ range: key })}
                      aria-current={key === rangeKey ? "true" : undefined}
                      scroll={false}
                    >
                      {key === "1w" ? "1 week" : key === "2w" ? "2 weeks" : "4 weeks"}
                    </Link>
                  ))}
                </div>
                <Link href={scheduleHref({ max: !maximized })} className="btn btn-small" scroll={false}>
                  {maximized ? "Exit full view" : "Maximize"}
                </Link>
              </div>
            </div>
            <div className="tl-nav">
              <Link href={scheduleHref({ at: anchor - step })} className="btn btn-small" scroll={false} aria-label="Previous period">
                ‹ Prev
              </Link>
              <Link href={scheduleHref({ at: null })} className="btn btn-small btn-primary" scroll={false}>
                Today
              </Link>
              <Link href={scheduleHref({ at: anchor + step })} className="btn btn-small" scroll={false} aria-label="Next period">
                Next ›
              </Link>
              <span className="hint">
                {formatDay(from)} – {formatDay(until - 1)}
              </span>
            </div>
            {members.length === 0 ? (
              <div className="empty">Add members to see the schedule.</div>
            ) : (
              <div className={maximized ? "timeline-max" : undefined}>
                <Timeline rows={rows} segments={segments} from={from} until={until} now={now} hrefFor={hrefFor} selected={selected} />
              </div>
            )}
          </div>
        );

        if (maximized) return <div style={{ marginBottom: 16 }}>{scheduleCard}</div>;

        return (
          <div className="grid-2" style={{ gridTemplateColumns: "1fr 2fr" }}>
            <div className="card">
              <h2>On call now</h2>
              {currentSegment ? (
                <div className="oncall-now">
                  <div className="avatar">{initials(people.get(currentSegment.email)?.name ?? currentSegment.email)}</div>
                  <div>
                    <div style={{ fontWeight: 600, color: "var(--heading)" }}>{people.get(currentSegment.email)?.name ?? currentSegment.email}</div>
                    <div className="hint">{formatRange(currentSegment.startsAt, currentSegment.endsAt)}</div>
                    {currentSegment.overrideId && <span className="badge badge-override">Override</span>}
                  </div>
                </div>
              ) : (
                <div className="empty">No one is on call.</div>
              )}
            </div>
            {scheduleCard}
          </div>
        );
      })()}

      {selected && (
        <div className="card edit-panel" id="edit" style={{ marginTop: 16 }}>
          {selectedPassed ? (
            <>
              <div className="card-title">
                <h2>Past period</h2>
                <span className="hint">{formatRange(selected.startsAt, selected.endsAt)}</span>
              </div>
              <div className="empty">This period has already passed and can&apos;t be changed.</div>
            </>
          ) : selected.overrideId ? (
            <>
              <div className="card-title">
                <h2>Edit override</h2>
                <span className="hint">{formatRange(selected.startsAt, selected.endsAt)}</span>
              </div>
              {canManage ? (
                <>
                  <form action={updateOverride}>
                    <input type="hidden" name="shift_id" value={shift.id} />
                    <input type="hidden" name="override_id" value={selected.overrideId} />
                    <div className="edit-grid">
                      <div>
                        <label htmlFor="edit-email">Covered by</label>
                        <select id="edit-email" name="email" defaultValue={selected.email}>
                          {members.map((m) => (
                            <option key={m.id} value={m.email}>
                              {people.get(m.email)?.name ?? m.email}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="edit-start">From</label>
                        {selectedIsStarted ? (
                          <input id="edit-start" value={formatDateTime(selected.startsAt)} disabled />
                        ) : (
                          <input id="edit-start" name="starts_at" type="datetime-local" required defaultValue={toLocalInputValue(selected.startsAt)} />
                        )}
                      </div>
                      <div>
                        <label htmlFor="edit-end">Until</label>
                        <input id="edit-end" name="ends_at" type="datetime-local" required defaultValue={toLocalInputValue(selected.endsAt)} />
                      </div>
                      <div>
                        <button className="btn btn-primary" type="submit">
                          Save override
                        </button>
                      </div>
                    </div>
                    {selectedIsStarted && <div className="hint" style={{ marginTop: 8 }}>This override has started, so its start time is fixed.</div>}
                  </form>
                  {liveOverrideIds.has(selected.overrideId) && (
                    <form action={deleteOverride} style={{ marginTop: 12 }}>
                      <input type="hidden" name="shift_id" value={shift.id} />
                      <input type="hidden" name="override_id" value={selected.overrideId} />
                      <button className="btn btn-danger btn-small" type="submit">
                        Cancel override
                      </button>
                    </form>
                  )}
                </>
              ) : (
                <div className="empty">Only admins and engineers can edit overrides.</div>
              )}
            </>
          ) : (
            <>
              <div className="card-title">
                <h2>Override this period</h2>
                <span className="hint">{formatRange(selected.startsAt, selected.endsAt)}</span>
              </div>
              {canManage ? (
                <form action={createOverride}>
                  <input type="hidden" name="shift_id" value={shift.id} />
                  <div className="edit-grid">
                    <div>
                      <label htmlFor="new-email">Covered by</label>
                      <select id="new-email" name="email" defaultValue={selected.email}>
                        {members.map((m) => (
                          <option key={m.id} value={m.email}>
                            {people.get(m.email)?.name ?? m.email}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="new-start">From</label>
                      <input id="new-start" name="starts_at" type="datetime-local" required defaultValue={toLocalInputValue(Math.max(selected.startsAt, Math.floor(now / 60000) * 60000))} />
                    </div>
                    <div>
                      <label htmlFor="new-end">Until</label>
                      <input id="new-end" name="ends_at" type="datetime-local" required defaultValue={toLocalInputValue(selected.endsAt)} />
                    </div>
                    <div>
                      <button className="btn btn-primary" type="submit">
                        Create override
                      </button>
                    </div>
                  </div>
                  <div className="hint" style={{ marginTop: 8 }}>
                    {selectedName} is on call for this period. Pick who covers instead. Overrides can&apos;t start in the past.
                  </div>
                </form>
              ) : (
                <div className="empty">Only admins and engineers can create overrides.</div>
              )}
            </>
          )}
          <div style={{ marginTop: 12 }}>
            <Link href={scheduleHref({ at: query.at ? Number(query.at) : null })} scroll={false}>
              Close
            </Link>
          </div>
        </div>
      )}

      <div className="grid-2" style={{ marginTop: 16 }}>
        <div className="card">
          <h2>Rotation order</h2>
          {members.length === 0 ? (
            <div className="empty">No members yet.</div>
          ) : (
            <table>
              <tbody>
                {members.map((m, index) => (
                  <tr key={m.id}>
                    <td style={{ width: 28 }} className="hint">
                      {index + 1}
                    </td>
                    <td>
                      <div>{m.name ?? m.email}</div>
                      {m.name && <div className="hint">{m.email}</div>}
                    </td>
                    <td>
                      {m.accountStatus === "invited" && <span className="badge badge-muted">Invited</span>}
                      {m.accountStatus === "pending" && <span className="badge">Awaiting approval</span>}
                      {m.accountStatus === "active" && <span className="badge badge-aqua">Active</span>}
                    </td>
                    {canManage && (
                      <td className="actions">
                        <span className="move-buttons">
                          <form action={moveMember}>
                            <input type="hidden" name="shift_id" value={shift.id} />
                            <input type="hidden" name="member_id" value={m.id} />
                            <input type="hidden" name="direction" value="up" />
                            <button className="btn btn-small" type="submit" disabled={index === 0} aria-label="Move up">
                              ↑
                            </button>
                          </form>
                          <form action={moveMember}>
                            <input type="hidden" name="shift_id" value={shift.id} />
                            <input type="hidden" name="member_id" value={m.id} />
                            <input type="hidden" name="direction" value="down" />
                            <button className="btn btn-small" type="submit" disabled={index === members.length - 1} aria-label="Move down">
                              ↓
                            </button>
                          </form>
                        </span>
                        <form action={removeMember} style={{ display: "inline", marginLeft: 8 }}>
                          <input type="hidden" name="shift_id" value={shift.id} />
                          <input type="hidden" name="member_id" value={m.id} />
                          <button className="btn btn-small btn-danger" type="submit">
                            Remove
                          </button>
                        </form>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {canManage && (
            <form action={addMember} style={{ marginTop: 16 }} className="form-row">
              <input type="hidden" name="shift_id" value={shift.id} />
              <div className="grow-2">
                <label htmlFor="email">Add by email</label>
                <input id="email" name="email" type="email" required placeholder="name@company.com" />
              </div>
              <div>
                <button className="btn" type="submit">
                  Add to end of rotation
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="card">
          <h2>Overrides</h2>
          {overrideRows.length === 0 ? (
            <div className="empty">No overrides.</div>
          ) : (
            <table>
              <tbody>
                {segments
                  .filter((s) => s.overrideId)
                  .map((s) => (
                    <tr key={`${s.overrideId}-${s.startsAt}`}>
                      <td>{people.get(s.email)?.name ?? s.email}</td>
                      <td className="hint">{formatRange(s.startsAt, s.endsAt)}</td>
                      <td className="actions">
                        <Link href={hrefFor(s)} className="btn btn-small" scroll={false}>
                          Edit
                        </Link>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
          {segments.filter((s) => s.overrideId).length === 0 && overrideRows.length > 0 && (
            <div className="hint" style={{ marginTop: 8 }}>Overrides outside the selected range are not listed.</div>
          )}
        </div>
      </div>
    </main>
  );
}
