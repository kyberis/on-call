import { desc } from "drizzle-orm";

import { approveUser, changeRole, createUser, deleteUser, dismissFlashPassword, rejectUser, resetPassword } from "@/lib/actions/users";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { readFlashPassword } from "@/lib/flash";
import { Alert } from "@/components/Alert";

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  const admin = await requireRole(["admin"]);
  const params = await searchParams;
  const flash = await readFlashPassword();

  const all = await db.select().from(users).orderBy(desc(users.createdAt));
  const pending = all.filter((u) => u.status === "pending");

  return (
    <main className="page">
      <div className="page-header">
        <h1>Users</h1>
      </div>
      <Alert error={params.error} notice={params.notice} />

      {flash && (
        <div className="alert alert-secret">
          <div style={{ marginBottom: 8 }}>
            Temporary password for <strong>{flash.email}</strong>. It will not be shown again.
          </div>
          <div className="secret">{flash.password}</div>
          <form action={dismissFlashPassword} style={{ marginTop: 12 }}>
            <button className="btn btn-small" type="submit">
              I&apos;ve copied it
            </button>
          </form>
        </div>
      )}

      {pending.length > 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h2>Pending registrations</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Approve as</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {pending.map((u) => (
                  <tr key={u.id}>
                    <td>{u.name}</td>
                    <td>{u.email}</td>
                    <td>
                      <form action={approveUser} className="form-row">
                        <input type="hidden" name="id" value={u.id} />
                        <select name="role" defaultValue="engineer" style={{ width: "auto" }}>
                          <option value="engineer">Engineer</option>
                          <option value="admin">Admin</option>
                        </select>
                        <button className="btn btn-small btn-primary" type="submit">
                          Approve
                        </button>
                      </form>
                    </td>
                    <td className="actions">
                      <form action={rejectUser}>
                        <input type="hidden" name="id" value={u.id} />
                        <button className="btn btn-small btn-danger" type="submit">
                          Reject
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="card table-wrap" style={{ marginBottom: 16 }}>
        <h2>All users</h2>
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {all.map((u) => {
              const isSelf = u.id === admin.id;
              return (
                <tr key={u.id}>
                  <td>
                    {u.name} {isSelf && <span className="hint">(you)</span>}
                  </td>
                  <td>{u.email}</td>
                  <td>
                    <form action={changeRole} className="form-row">
                      <input type="hidden" name="id" value={u.id} />
                      <select name="role" defaultValue={u.role} disabled={isSelf || u.status === "pending"} style={{ width: "auto" }}>
                        <option value="engineer">Engineer</option>
                        <option value="admin">Admin</option>
                      </select>
                      {!isSelf && u.status === "active" && (
                        <button className="btn btn-small" type="submit">
                          Save
                        </button>
                      )}
                    </form>
                  </td>
                  <td>{u.status === "active" ? <span className="badge badge-aqua">Active</span> : <span className="badge">Pending</span>}</td>
                  <td className="actions">
                    {u.status === "active" && (
                      <form action={resetPassword} style={{ display: "inline" }}>
                        <input type="hidden" name="id" value={u.id} />
                        <button className="btn btn-small" type="submit">
                          Reset password
                        </button>
                      </form>
                    )}{" "}
                    {!isSelf && u.status === "active" && (
                      <form action={deleteUser} style={{ display: "inline" }}>
                        <input type="hidden" name="id" value={u.id} />
                        <button className="btn btn-small btn-danger" type="submit">
                          Delete
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h2>Create user</h2>
        <form action={createUser} className="form-row">
          <div>
            <label htmlFor="name">Name</label>
            <input id="name" name="name" required />
          </div>
          <div>
            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" required />
          </div>
          <div>
            <label htmlFor="role">Role</label>
            <select id="role" name="role" defaultValue="engineer">
              <option value="engineer">Engineer</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div>
            <button className="btn btn-primary" type="submit">
              Create and generate password
            </button>
          </div>
        </form>
        <div className="hint" style={{ marginTop: 8 }}>
          The generated password is shown once. Share it with the person directly.
        </div>
      </div>
    </main>
  );
}
