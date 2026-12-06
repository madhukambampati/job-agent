import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/url-encoder")({
  component: () => (
    <ToolPage id="url-encoder">
      <TextTool id="url-encoder" />
    </ToolPage>
  ),
});
