import { createFileRoute } from "@tanstack/react-router";
import FileInspector from "@platform/image-tools/inspector";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/file-inspector")({
  component: () => (
    <ToolPage id="file-inspector">
      <FileInspector />
    </ToolPage>
  ),
});
