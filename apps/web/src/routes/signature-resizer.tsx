import { createFileRoute } from "@tanstack/react-router";
import SignaturePrep from "@platform/gov-center/signature";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/signature-resizer")({
  component: () => (
    <ToolPage id="signature-resizer">
      <SignaturePrep />
    </ToolPage>
  ),
});
