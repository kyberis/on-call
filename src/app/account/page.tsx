import { changePassword } from "@/lib/actions/account";
import { requireUser } from "@/lib/auth";
import { Alert } from "@/components/Alert";

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  const user = await requireUser();
  const params = await searchParams;

  return (
    <main className="page" style={{ maxWidth: 560 }}>
      <h1>Account</h1>
      <div className="card" style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 600, color: "var(--heading)" }}>{user.name}</div>
        <div className="hint">
          {user.email} · {user.role}
        </div>
      </div>
      <div className="card">
        <h2>Change password</h2>
        <Alert error={params.error} notice={params.notice} />
        <form action={changePassword}>
          <div className="field">
            <label htmlFor="current_password">Current password</label>
            <input id="current_password" name="current_password" type="password" required autoComplete="current-password" />
          </div>
          <div className="field">
            <label htmlFor="new_password">New password</label>
            <input id="new_password" name="new_password" type="password" minLength={8} required autoComplete="new-password" />
          </div>
          <div className="field">
            <label htmlFor="confirm_password">Confirm new password</label>
            <input id="confirm_password" name="confirm_password" type="password" minLength={8} required autoComplete="new-password" />
          </div>
          <button className="btn btn-primary" type="submit">
            Update password
          </button>
        </form>
      </div>
    </main>
  );
}
