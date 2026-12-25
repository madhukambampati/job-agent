import { createFileRoute } from "@tanstack/react-router";
import Archive from "@platform/file-center/archive";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/file-locker")({
  component: () => <ToolPage id="file-locker"><Archive mode="lock" /></ToolPage>,
});
