import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { AUTH_CONFIG, requestPasswordReset, signInWithEmail, signInWithGoogle, signUpWithEmail } from "@/lib/auth-client";

const field = "w-full rounded-lg border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring";

export function AuthShell({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 pt-28 pb-16">
      <div className="dot-grid w-full max-w-md rounded-3xl border bg-card p-8 shadow-xl">
        <p className="font-mono text-xs uppercase tracking-widest text-primary">Job Agent</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{sub}</p>
        <div className="mt-6">{children}</div>
      </div>
    </main>
  );
}

export function AuthForm({ mode }: { mode: "signin" | "signup" }) {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    if (forgot) {
      const r = await requestPasswordReset(email);
      setLoading(false);
      if (r.success) setResetSent(true);
      else setError("We couldn't send the reset email right now. Please try again.");
      return;
    }
    const r = mode === "signin" ? await signInWithEmail(email, password) : await signUpWithEmail(email, password, name || undefined);
    setLoading(false);
    if (!r.success) return setError(r.error?.message ?? "Something went wrong. Please try again.");
    navigate({ to: "/", search: { view: "find" }, hash: "workspace" });
  }

  if (resetSent) {
    return (
      <div className="space-y-4 text-sm">
        <p className="rounded-lg border border-success/40 bg-success/10 p-3">If an account exists for <b>{email}</b>, a reset link is on its way. It expires in {Math.round(AUTH_CONFIG.passwordResetTokenExpiresIn / 60)} minutes.</p>
        <button onClick={() => { setForgot(false); setResetSent(false); }} className="font-medium text-primary">Back to sign in</button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
      {mode === "signup" && (
        <label className="block text-xs font-medium">Name<input value={name} onChange={(e) => setName(e.target.value)} className={`${field} mt-1`} autoComplete="name" /></label>
      )}
      <label className="block text-xs font-medium">Email<input type="email" required value={email} onChange={(e) => { setEmail(e.target.value); setError(null); }} className={`${field} mt-1`} autoComplete="email" /></label>
      {!forgot && (
        <label className="block text-xs font-medium">Password<input type="password" required minLength={8} value={password} onChange={(e) => { setPassword(e.target.value); setError(null); }} className={`${field} mt-1`} autoComplete={mode === "signin" ? "current-password" : "new-password"} /></label>
      )}
      {mode === "signin" && AUTH_CONFIG.passwordResetEnabled && (
        <button type="button" onClick={() => { setForgot(!forgot); setError(null); }} className="text-xs font-medium text-primary">{forgot ? "Back to sign in" : "Forgot password?"}</button>
      )}
      <button type="submit" disabled={loading} className="w-full rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-all duration-300 hover:bg-primary/90 disabled:opacity-60">
        {loading ? "Please wait…" : forgot ? "Send reset link" : mode === "signin" ? "Sign in" : "Create account"}
      </button>
      {!forgot && AUTH_CONFIG.googleEnabled && (
        <button type="button" onClick={() => { void signInWithGoogle(); }} className="w-full rounded-lg border px-5 py-2.5 text-sm font-medium hover:bg-muted">Continue with Google</button>
      )}
      <p className="pt-2 text-center text-sm text-muted-foreground">
        {mode === "signin" ? <>New here? <Link to="/signup" className="font-medium text-primary">Create an account</Link></> : <>Already have an account? <Link to="/signin" className="font-medium text-primary">Sign in</Link></>}
      </p>
    </form>
  );
}
