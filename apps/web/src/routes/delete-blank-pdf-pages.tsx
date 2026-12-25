import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/pdf-tools/blank-pages";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/delete-blank-pdf-pages")({
  component: () => <ToolPage id="delete-blank-pdf-pages"><Tool /></ToolPage>,
});
