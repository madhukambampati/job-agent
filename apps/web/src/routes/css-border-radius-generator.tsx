import { createFileRoute } from "@tanstack/react-router";
import CssGenerator from "@platform/dev-tools/css";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/css-border-radius-generator")({
  component: () => <ToolPage id="css-border-radius-generator"><CssGenerator id="css-border-radius-generator" /></ToolPage>,
});
