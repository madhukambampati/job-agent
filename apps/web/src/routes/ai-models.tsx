import { createFileRoute } from "@tanstack/react-router";
import ModelManager from "@platform/private-ai/model-manager";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/ai-models")({
  component: () => (
    <ToolPage id="ai-models">
      <ModelManager />
    </ToolPage>
  ),
});
