import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/morse-code")({
  component: () => (
    <ToolPage id="morse-code">
      <TextTool id="morse-code" />
    </ToolPage>
  ),
});
