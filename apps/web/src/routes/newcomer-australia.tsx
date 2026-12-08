import { createFileRoute } from "@tanstack/react-router";
import { AustraliaGuide } from "@platform/newcomer-hub/guide";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/newcomer-australia")({
  component: () => (
    <ToolPage id="newcomer-australia">
      <AustraliaGuide />
    </ToolPage>
  ),
});
