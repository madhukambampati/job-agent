import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/iban-validator")({
  component: () => (
    <ToolPage id="iban-validator">
      <TextTool id="iban-validator" />
    </ToolPage>
  ),
});
