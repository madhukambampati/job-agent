import { createFileRoute } from "@tanstack/react-router";
import CanadaHub from "@platform/newcomer-hub/hub";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/newcomer-canada")({
  component: () => (
    <ToolPage id="newcomer-canada">
      <CanadaHub />
    </ToolPage>
  ),
});
