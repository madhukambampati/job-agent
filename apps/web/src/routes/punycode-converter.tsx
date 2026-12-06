import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/punycode-converter")({
  component: () => (
    <ToolPage id="punycode-converter">
      <TextTool id="punycode-converter" />
    </ToolPage>
  ),
});
