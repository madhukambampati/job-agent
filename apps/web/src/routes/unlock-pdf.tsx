import { createFileRoute } from "@tanstack/react-router";
import UnlockPdf from "@platform/pdf-tools/unlock";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/unlock-pdf")({
  component: () => (
    <ToolPage id="unlock-pdf">
      <UnlockPdf />
    </ToolPage>
  ),
});
