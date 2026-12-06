import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/mime-type-lookup")({
  component: () => (
    <ToolPage id="mime-type-lookup">
      <TextTool id="mime-type-lookup" />
    </ToolPage>
  ),
});
