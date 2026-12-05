import { createFileRoute } from "@tanstack/react-router";
import CompressPdf from "@platform/pdf-tools/compress";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/compress-pdf-to-200kb")({
  component: () => (
    <ToolPage id="compress-pdf-to-200kb">
      <CompressPdf defaultMode="target" defaultMaxKb={200} />
    </ToolPage>
  ),
});
