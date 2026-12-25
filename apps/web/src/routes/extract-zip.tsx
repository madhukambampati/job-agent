import { createFileRoute } from "@tanstack/react-router";
import Archive from "@platform/file-center/archive";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/extract-zip")({
  component: () => <ToolPage id="extract-zip"><Archive mode="extract" /></ToolPage>,
});
