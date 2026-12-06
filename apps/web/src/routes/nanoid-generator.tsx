import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/nanoid-generator")({
  component: () => (
    <ToolPage id="nanoid-generator">
      <TextTool id="nanoid-generator" />
    </ToolPage>
  ),
});
