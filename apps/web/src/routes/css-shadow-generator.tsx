import { createFileRoute } from "@tanstack/react-router";
import CssGenerator from "@platform/dev-tools/css";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/css-shadow-generator")({
  component: () => <ToolPage id="css-shadow-generator"><CssGenerator id="css-shadow-generator" /></ToolPage>,
});
