import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/roman-numeral-converter")({
  component: () => (
    <ToolPage id="roman-numeral-converter">
      <TextTool id="roman-numeral-converter" />
    </ToolPage>
  ),
});
