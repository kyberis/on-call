import { login } from "@/lib/actions/auth";
import { Alert } from "@/components/Alert";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  const params = await searchParams;
  return (
    <main className="auth">
      <h1 style={{ textAlign: "center" }}>On-call</h1>
      <div className="card">
        <h2>Log in</h2>
        <Alert error={params.error} notice={params.notice} />
        <form action={login}>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" required autoComplete="username" />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input id="password" name="password" type="password" required autoComplete="current-password" />
          </div>
          <button className="btn btn-primary btn-block" type="submit">
            Log in
          </button>
        </form>
        <p className="hint" style={{ marginTop: 16 }}>
          New here? <a href="/register">Register with your invited email</a>.
        </p>
      </div>
    </main>
  );
}
