import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/ulid-generator")({
  component: () => (
    <ToolPage id="ulid-generator">
      <TextTool id="ulid-generator" />
    </ToolPage>
  ),
});
