import { createFileRoute } from "@tanstack/react-router";
import DesignStudio from "@platform/studios/design";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/design-studio")({
  component: () => (
    <ToolPage id="design-studio">
      <DesignStudio />
    </ToolPage>
  ),
});
