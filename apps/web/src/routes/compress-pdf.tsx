import { createFileRoute } from "@tanstack/react-router";
import CompressPdf from "@platform/pdf-tools/compress";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/compress-pdf")({
  component: () => (
    <ToolPage id="compress-pdf">
      <CompressPdf />
    </ToolPage>
  ),
});
