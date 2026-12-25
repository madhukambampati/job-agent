import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/curl-converter")({
  component: () => (
    <ToolPage id="curl-converter">
      <TextTool id="curl-converter" />
    </ToolPage>
  ),
});
