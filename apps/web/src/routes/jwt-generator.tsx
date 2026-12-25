import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/jwt-generator")({
  component: () => (
    <ToolPage id="jwt-generator">
      <TextTool id="jwt-generator" />
    </ToolPage>
  ),
});
