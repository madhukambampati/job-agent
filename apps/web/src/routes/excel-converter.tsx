import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/data-lab/excel";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/excel-converter")({
  component: () => (
    <ToolPage id="excel-converter">
      <Tool />
    </ToolPage>
  ),
});
