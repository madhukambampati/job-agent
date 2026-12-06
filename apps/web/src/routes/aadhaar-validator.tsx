import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/aadhaar-validator")({
  component: () => (
    <ToolPage id="aadhaar-validator">
      <TextTool id="aadhaar-validator" />
    </ToolPage>
  ),
});
