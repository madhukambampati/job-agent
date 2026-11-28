import { createFileRoute } from "@tanstack/react-router";
import { AuthForm, AuthShell } from "@/components/auth-form";

export const Route = createFileRoute("/signup")({
  component: () => (
    <AuthShell title="Create your account" sub="Anything you've already set up as a guest moves into your account automatically.">
      <AuthForm mode="signup" />
    </AuthShell>
  ),
});
