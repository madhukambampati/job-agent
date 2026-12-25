import { createFileRoute } from "@tanstack/react-router";
import CssGenerator from "@platform/dev-tools/css";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/css-button-generator")({
  component: () => <ToolPage id="css-button-generator"><CssGenerator id="css-button-generator" /></ToolPage>,
});
