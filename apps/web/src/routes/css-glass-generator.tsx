import { createFileRoute } from "@tanstack/react-router";
import CssGenerator from "@platform/dev-tools/css";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/css-glass-generator")({
  component: () => <ToolPage id="css-glass-generator"><CssGenerator id="css-glass-generator" /></ToolPage>,
});
