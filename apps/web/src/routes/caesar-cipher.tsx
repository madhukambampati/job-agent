import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/caesar-cipher")({
  component: () => (
    <ToolPage id="caesar-cipher">
      <TextTool id="caesar-cipher" />
    </ToolPage>
  ),
});
