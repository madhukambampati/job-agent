import { createFileRoute } from "@tanstack/react-router";
import TextCompare from "@platform/everyday-tools/text-compare";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/text-compare")({
  component: () => (
    <ToolPage id="text-compare">
      <TextCompare />
    </ToolPage>
  ),
});
