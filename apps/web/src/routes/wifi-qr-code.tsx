import { createFileRoute } from "@tanstack/react-router";
import FormQr from "@platform/everyday-tools/form-qr";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/wifi-qr-code")({
  component: () => <ToolPage id="wifi-qr-code"><FormQr kind="wifi" /></ToolPage>,
});
