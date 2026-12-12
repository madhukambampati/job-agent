import { createFileRoute } from "@tanstack/react-router";
import QrGenerator from "@platform/everyday-tools/qr-code-generator";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/qr-code-generator")({
  component: () => (
    <ToolPage id="qr-code-generator">
      <QrGenerator />
    </ToolPage>
  ),
});
