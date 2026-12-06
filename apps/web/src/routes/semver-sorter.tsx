import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/semver-sorter")({
  component: () => (
    <ToolPage id="semver-sorter">
      <TextTool id="semver-sorter" />
    </ToolPage>
  ),
});
