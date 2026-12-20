import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/image-tools/batch-file-renamer";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/batch-file-renamer")({
  component: () => <ToolPage id="batch-file-renamer"><Tool /></ToolPage>,
});
