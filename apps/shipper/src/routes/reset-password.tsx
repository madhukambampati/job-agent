import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { AuthShell } from "@/components/auth-form";
import { resetPassword } from "@/lib/auth-client";

export const Route = createFileRoute("/reset-password")({
  validateSearch: (s: Record<string, unknown>): { token?: string; error?: string } => ({
    token: typeof s.token === "string" ? s.token : undefined,
    error: typeof s.error === "string" ? s.error : undefined,
  }),
  component: ResetPassword,
});

const field = "w-full rounded-lg border bg-background px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

function ResetPassword() {
  const { token, error: linkError } = Route.useSearch();
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  if (!token || linkError) {
    return (
      <AuthShell title="Link expired" sub="This reset link is missing, already used, or has expired.">
        <Link to="/signin" className="inline-block rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">Request a new link</Link>
      </AuthShell>
    );
  }
  if (done) {
    return (
      <AuthShell title="Password updated" sub="You can now sign in with your new password.">
        <Link to="/signin" className="inline-block rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">Sign in</Link>
      </AuthShell>
    );
  }
  return (
    <AuthShell title="Choose a new password" sub="At least 8 characters.">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (pw !== confirm) return setError("Passwords don't match.");
          setLoading(true);
          const r = await resetPassword(token, pw);
          setLoading(false);
          if (r.success) setDone(true);
          else setError(r.error?.message ?? "Couldn't reset your password. Please try again.");
        }}
        className="space-y-3"
      >
        {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        <label className="block text-xs font-medium">New password<input type="password" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} className={`${field} mt-1`} autoComplete="new-password" /></label>
        <label className="block text-xs font-medium">Confirm password<input type="password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} className={`${field} mt-1`} autoComplete="new-password" /></label>
        <button disabled={loading} className="w-full rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">{loading ? "Saving…" : "Update password"}</button>
      </form>
    </AuthShell>
  );
}
