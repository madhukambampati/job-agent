import { createFileRoute } from "@tanstack/react-router";
import PasswordGenerator from "@platform/everyday-tools/password";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/password-generator")({
  component: () => (
    <ToolPage id="password-generator">
      <PasswordGenerator />
    </ToolPage>
  ),
});
