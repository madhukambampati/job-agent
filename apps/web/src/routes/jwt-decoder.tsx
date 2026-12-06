import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/jwt-decoder")({
  component: () => (
    <ToolPage id="jwt-decoder">
      <TextTool id="jwt-decoder" />
    </ToolPage>
  ),
});
