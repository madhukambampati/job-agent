import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/data-lab/sql";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/sql-playground")({
  component: () => (
    <ToolPage id="sql-playground">
      <Tool />
    </ToolPage>
  ),
});
