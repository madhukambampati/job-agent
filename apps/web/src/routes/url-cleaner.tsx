import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/url-cleaner")({
  component: () => (
    <ToolPage id="url-cleaner">
      <TextTool id="url-cleaner" />
    </ToolPage>
  ),
});
