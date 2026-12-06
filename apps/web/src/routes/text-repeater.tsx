import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/text-repeater")({
  component: () => (
    <ToolPage id="text-repeater">
      <TextTool id="text-repeater" />
    </ToolPage>
  ),
});
