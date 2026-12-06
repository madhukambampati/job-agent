import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/base32")({
  component: () => (
    <ToolPage id="base32">
      <TextTool id="base32" />
    </ToolPage>
  ),
});
