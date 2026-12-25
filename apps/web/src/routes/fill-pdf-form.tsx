import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/pdf-tools/fill";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/fill-pdf-form")({
  component: () => <ToolPage id="fill-pdf-form"><Tool /></ToolPage>,
});
