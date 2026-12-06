import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/number-base-converter")({
  component: () => (
    <ToolPage id="number-base-converter">
      <TextTool id="number-base-converter" />
    </ToolPage>
  ),
});
