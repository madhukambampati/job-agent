import { createFileRoute } from "@tanstack/react-router";
import CitationGenerator from "@platform/student-tools/citation";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/citation-generator")({
  component: () => (
    <ToolPage id="citation-generator">
      <CitationGenerator />
    </ToolPage>
  ),
});
