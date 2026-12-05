import { createFileRoute } from "@tanstack/react-router";
import StandardsList from "@platform/gov-center/standards";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/government-standards")({
  component: () => (
    <ToolPage id="government-standards">
      <StandardsList />
    </ToolPage>
  ),
});
