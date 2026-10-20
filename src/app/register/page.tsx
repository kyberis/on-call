import { register } from "@/lib/actions/auth";
import { Alert } from "@/components/Alert";

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const params = await searchParams;
  return (
    <main className="auth">
      <h1 style={{ textAlign: "center" }}>On-call</h1>
      <div className="card">
        <h2>Register</h2>
        <p className="hint" style={{ marginTop: 0 }}>
          Use the email an admin added you with. An admin approves each registration before you can log in.
        </p>
        <Alert error={params.error} />
        <form action={register}>
          <div className="field">
            <label htmlFor="email">Invited email</label>
            <input id="email" name="email" type="email" required />
          </div>
          <div className="field">
            <label htmlFor="name">Full name</label>
            <input id="name" name="name" required />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input id="password" name="password" type="password" minLength={8} required autoComplete="new-password" />
            <div className="hint">At least 8 characters.</div>
          </div>
          <button className="btn btn-primary btn-block" type="submit">
            Register
          </button>
        </form>
        <p className="hint" style={{ marginTop: 16 }}>
          <a href="/login">Back to log in</a>
        </p>
      </div>
    </main>
  );
}
