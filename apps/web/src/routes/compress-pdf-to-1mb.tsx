import { createFileRoute } from "@tanstack/react-router";
import CompressPdf from "@platform/pdf-tools/compress";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/compress-pdf-to-1mb")({
  component: () => (
    <ToolPage id="compress-pdf-to-1mb">
      <CompressPdf defaultMode="target" defaultMaxKb={1000} />
    </ToolPage>
  ),
});
