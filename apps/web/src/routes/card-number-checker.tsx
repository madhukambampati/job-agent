import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/card-number-checker")({
  component: () => (
    <ToolPage id="card-number-checker">
      <TextTool id="card-number-checker" />
    </ToolPage>
  ),
});
