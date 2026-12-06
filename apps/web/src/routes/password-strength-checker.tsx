import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/password-strength-checker")({
  component: () => (
    <ToolPage id="password-strength-checker">
      <TextTool id="password-strength-checker" />
    </ToolPage>
  ),
});
