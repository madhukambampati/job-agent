import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/lorem-ipsum-generator")({
  component: () => (
    <ToolPage id="lorem-ipsum-generator">
      <TextTool id="lorem-ipsum-generator" />
    </ToolPage>
  ),
});
