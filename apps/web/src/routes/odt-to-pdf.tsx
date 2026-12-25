import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/pdf-tools/file-to-pdf";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/odt-to-pdf")({
  component: () => (
    <ToolPage id="odt-to-pdf">
      <Tool kind="odt" />
    </ToolPage>
  ),
});
