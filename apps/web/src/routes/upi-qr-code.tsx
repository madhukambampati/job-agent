import { createFileRoute } from "@tanstack/react-router";
import FormQr from "@platform/everyday-tools/form-qr";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/upi-qr-code")({
  component: () => <ToolPage id="upi-qr-code"><FormQr kind="upi" /></ToolPage>,
});
