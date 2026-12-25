import { createFileRoute } from "@tanstack/react-router";
import QrScanner from "@platform/everyday-tools/qr-scanner";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/qr-code-scanner")({
  component: () => <ToolPage id="qr-code-scanner"><QrScanner /></ToolPage>,
});
