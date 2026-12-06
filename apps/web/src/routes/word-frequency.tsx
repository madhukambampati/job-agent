import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/word-frequency")({
  component: () => (
    <ToolPage id="word-frequency">
      <TextTool id="word-frequency" />
    </ToolPage>
  ),
});
