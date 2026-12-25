import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/gitignore-generator")({
  component: () => (
    <ToolPage id="gitignore-generator">
      <TextTool id="gitignore-generator" />
    </ToolPage>
  ),
});
