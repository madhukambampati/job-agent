import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/ip-range-to-cidr")({
  component: () => (
    <ToolPage id="ip-range-to-cidr">
      <TextTool id="ip-range-to-cidr" />
    </ToolPage>
  ),
});
