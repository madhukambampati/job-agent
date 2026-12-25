import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/pdf-tools/annotate";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/annotate-pdf")({
  component: () => <ToolPage id="annotate-pdf"><Tool /></ToolPage>,
});
