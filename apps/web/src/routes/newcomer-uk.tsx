import { createFileRoute } from "@tanstack/react-router";
import { UkGuide } from "@platform/newcomer-hub/guide";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/newcomer-uk")({
  component: () => (
    <ToolPage id="newcomer-uk">
      <UkGuide />
    </ToolPage>
  ),
});
