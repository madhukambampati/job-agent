import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/pdf-tools/compare-pdf";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/compare-pdf")({
  component: () => <ToolPage id="compare-pdf"><Tool /></ToolPage>,
});
