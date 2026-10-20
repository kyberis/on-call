import { desc } from "drizzle-orm";

import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { auditEvents } from "@/lib/db/schema";
import { formatDateTime } from "@/lib/format";

export default async function AuditPage() {
  await requireRole(["admin"]);
  const events = await db.select().from(auditEvents).orderBy(desc(auditEvents.createdAt)).limit(200);

  return (
    <main className="page">
      <div className="page-header">
        <h1>Audit log</h1>
        <div className="hint">Latest 200 events.</div>
      </div>
      <div className="card table-wrap">
        {events.length === 0 ? (
          <div className="empty">No events yet.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>Action</th>
                <th>Target</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <td className="hint" style={{ whiteSpace: "nowrap" }}>
                    {formatDateTime(e.createdAt.getTime())}
                  </td>
                  <td>{e.actorEmail}</td>
                  <td>
                    <code>{e.action}</code>
                  </td>
                  <td>{e.target}</td>
                  <td className="hint">{e.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
