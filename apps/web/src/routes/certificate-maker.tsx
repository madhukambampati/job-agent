import { createFileRoute } from "@tanstack/react-router";
import BulkCards from "@platform/file-center/bulk-cards";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/certificate-maker")({
  component: () => <ToolPage id="certificate-maker"><BulkCards kind="certificate" /></ToolPage>,
});
