import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/certificate-decoder")({
  component: () => (
    <ToolPage id="certificate-decoder">
      <TextTool id="certificate-decoder" />
    </ToolPage>
  ),
});
