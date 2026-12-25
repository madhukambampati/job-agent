import { createFileRoute } from "@tanstack/react-router";
import CssGenerator from "@platform/dev-tools/css";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/css-grid-generator")({
  component: () => <ToolPage id="css-grid-generator"><CssGenerator id="css-grid-generator" /></ToolPage>,
});
