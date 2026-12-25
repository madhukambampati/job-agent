import { createFileRoute } from "@tanstack/react-router";
import CssGenerator from "@platform/dev-tools/css";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/css-text-shadow-generator")({
  component: () => <ToolPage id="css-text-shadow-generator"><CssGenerator id="css-text-shadow-generator" /></ToolPage>,
});
