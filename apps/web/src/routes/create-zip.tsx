import { createFileRoute } from "@tanstack/react-router";
import Archive from "@platform/file-center/archive";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/create-zip")({
  component: () => <ToolPage id="create-zip"><Archive mode="create" /></ToolPage>,
});
