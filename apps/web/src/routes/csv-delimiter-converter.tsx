import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/csv-delimiter-converter")({
  component: () => (
    <ToolPage id="csv-delimiter-converter">
      <TextTool id="csv-delimiter-converter" />
    </ToolPage>
  ),
});
