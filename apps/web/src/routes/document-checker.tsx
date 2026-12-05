import { createFileRoute } from "@tanstack/react-router";
import DocumentChecker from "@platform/gov-center/document-checker";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/document-checker")({
  component: () => (
    <ToolPage id="document-checker">
      <DocumentChecker />
    </ToolPage>
  ),
});
