import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/pdf-tools/file-to-pdf";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/powerpoint-to-pdf")({
  component: () => <ToolPage id="powerpoint-to-pdf"><Tool kind="slides" /></ToolPage>,
});
