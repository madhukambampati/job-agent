import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/data-lab/excel";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/excel-to-csv")({
  component: () => (
    <ToolPage id="excel-to-csv">
      <Tool direction="from-excel" />
    </ToolPage>
  ),
});
