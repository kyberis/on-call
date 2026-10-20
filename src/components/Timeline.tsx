import Link from "next/link";
import { DateTime } from "luxon";

import { TIMEZONE } from "@/lib/config";
import { formatDateTime } from "@/lib/format";
import type { Segment } from "@/lib/rotation";
import { handoffTicks, percentAt } from "@/lib/timeline";

// Brand colours, one per person, so each row reads as its own colour.
export const PALETTE = ["#301b5d", "#6542ff", "#957dff", "#03cf9e", "#b86bb2", "#f87a63", "#3fa7d9", "#7d7099"];

export type TimelineRow = { email: string; name: string; colorIndex: number };

export function Timeline({
  rows,
  segments,
  from,
  until,
  now,
  hrefFor,
  selected,
}: {
  rows: TimelineRow[];
  segments: Segment[];
  from: number;
  until: number;
  now: number;
  hrefFor: (segment: Segment) => string;
  selected: { startsAt: number; endsAt: number; email: string } | null;
}) {
  const ticks = handoffTicks(from, until);
  const dayLabels: number[] = [];
  for (let t = DateTime.fromMillis(from, { zone: TIMEZONE }).startOf("day").plus({ days: 1 }).toMillis(); t < until; t = DateTime.fromMillis(t, { zone: TIMEZONE }).plus({ days: 1 }).toMillis()) {
    dayLabels.push(t);
  }
  const nowPct = percentAt(now, from, until);

  return (
    <div className="timeline">
      <div className="tl-scroll">
        <div className="tl-inner">
          <div className="tl-row tl-axis">
            <div className="tl-label" />
            <div className="tl-track">
              {ticks.map((t) => (
                <span key={t} className="tl-tick-label" style={{ left: `${percentAt(t, from, until)}%` }}>
                  {DateTime.fromMillis(t, { zone: TIMEZONE }).toFormat("ccc d LLL")}
                </span>
              ))}
            </div>
          </div>

          {rows.map((row) => (
            <div className="tl-row" key={row.email}>
              <div className="tl-label" title={row.email}>
                <span className="tl-dot" style={{ background: PALETTE[row.colorIndex % PALETTE.length] }} />
                {row.name}
              </div>
              <div className="tl-track">
                {ticks.map((t) => (
                  <span key={t} className="tl-gridline" style={{ left: `${percentAt(t, from, until)}%` }} />
                ))}
                {dayLabels.map((t) => (
                  <span key={t} className="tl-dayline" style={{ left: `${percentAt(t, from, until)}%` }} />
                ))}
                <span className="tl-now" style={{ left: `${nowPct}%` }} />
                {segments
                  .filter((s) => s.email === row.email)
                  .map((s) => {
                    const left = Math.max(0, percentAt(s.startsAt, from, until));
                    const right = Math.min(100, percentAt(s.endsAt, from, until));
                    const isSelected = selected && selected.startsAt === s.startsAt && selected.email === s.email;
                    return (
                      <Link
                        key={`${s.startsAt}-${s.overrideId ?? "rotation"}`}
                        href={hrefFor(s)}
                        scroll={false}
                        title={`${row.name}: ${formatDateTime(s.startsAt)} to ${formatDateTime(s.endsAt)}${s.overrideId ? " (override)" : ""}`}
                        className={`tl-block${s.overrideId ? " is-override" : ""}${isSelected ? " is-selected" : ""}`}
                        style={{
                          left: `${left}%`,
                          width: `${Math.max(right - left, 0.5)}%`,
                          backgroundColor: PALETTE[row.colorIndex % PALETTE.length],
                        }}
                      >
                        {right - left > 12 ? row.name.split(" ")[0] : null}
                      </Link>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="tl-legend hint">
        Click a block to edit it. Striped blocks are overrides. The vertical line is now. Handoffs every Monday 09:00 {TIMEZONE}.
      </div>
    </div>
  );
}
