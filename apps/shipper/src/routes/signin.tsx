import { createFileRoute } from "@tanstack/react-router";
import { AuthForm, AuthShell } from "@/components/auth-form";

export const Route = createFileRoute("/signin")({
  component: () => (
    <AuthShell title="Welcome back" sub="Sign in to sync your résumé, drafts and tracked applications across devices.">
      <AuthForm mode="signin" />
    </AuthShell>
  ),
});
