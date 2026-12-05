import { createFileRoute } from "@tanstack/react-router";
import ProtectPdf from "@platform/pdf-tools/protect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/protect-pdf")({
  component: () => (
    <ToolPage id="protect-pdf">
      <ProtectPdf />
    </ToolPage>
  ),
});
