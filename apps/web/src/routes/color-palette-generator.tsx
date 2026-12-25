import { createFileRoute } from "@tanstack/react-router";
import CssGenerator from "@platform/dev-tools/css";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/color-palette-generator")({
  component: () => <ToolPage id="color-palette-generator"><CssGenerator id="color-palette-generator" /></ToolPage>,
});
