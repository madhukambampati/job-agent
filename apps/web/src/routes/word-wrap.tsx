import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/word-wrap")({
  component: () => (
    <ToolPage id="word-wrap">
      <TextTool id="word-wrap" />
    </ToolPage>
  ),
});
