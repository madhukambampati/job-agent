import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/pdf-tools/protect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/change-pdf-password")({
  component: () => <ToolPage id="change-pdf-password"><Tool change /></ToolPage>,
});
