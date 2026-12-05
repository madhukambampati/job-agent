import { createFileRoute } from "@tanstack/react-router";
import OrganizePdf from "@platform/pdf-tools/organize";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/organize-pdf")({
  component: () => (
    <ToolPage id="organize-pdf">
      <OrganizePdf />
    </ToolPage>
  ),
});
