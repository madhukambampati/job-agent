import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/data-lab/excel";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/csv-to-excel")({
  component: () => (
    <ToolPage id="csv-to-excel">
      <Tool direction="to-excel" />
    </ToolPage>
  ),
});
