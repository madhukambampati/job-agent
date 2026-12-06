import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/readability-checker")({
  component: () => (
    <ToolPage id="readability-checker">
      <TextTool id="readability-checker" />
    </ToolPage>
  ),
});
