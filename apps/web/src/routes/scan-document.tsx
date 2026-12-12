import { createFileRoute } from "@tanstack/react-router";
import ScanDocument from "@platform/pdf-tools/scan-document";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/scan-document")({
  component: () => (
    <ToolPage id="scan-document">
      <ScanDocument />
    </ToolPage>
  ),
});
