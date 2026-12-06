import { createFileRoute } from "@tanstack/react-router";
import FlattenPdf from "@platform/pdf-tools/flatten";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/flatten-pdf")({
  component: () => (
    <ToolPage id="flatten-pdf">
      <FlattenPdf />
    </ToolPage>
  ),
});
