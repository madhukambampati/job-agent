import { createFileRoute } from "@tanstack/react-router";
import BulkCards from "@platform/file-center/bulk-cards";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/id-card-maker")({
  component: () => <ToolPage id="id-card-maker"><BulkCards kind="id" /></ToolPage>,
});
