import { createFileRoute } from "@tanstack/react-router";
import ScamAwareness from "@platform/newcomer-hub/scams";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/scam-awareness")({
  component: () => (
    <ToolPage id="scam-awareness">
      <ScamAwareness />
    </ToolPage>
  ),
});
