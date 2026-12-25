import { createFileRoute } from "@tanstack/react-router";
import CssGenerator from "@platform/dev-tools/css";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/css-gradient-generator")({
  component: () => <ToolPage id="css-gradient-generator"><CssGenerator id="css-gradient-generator" /></ToolPage>,
});
