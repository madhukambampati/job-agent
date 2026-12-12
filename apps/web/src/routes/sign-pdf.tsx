import { createFileRoute } from "@tanstack/react-router";
import SignPdf from "@platform/pdf-tools/sign-pdf";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/sign-pdf")({
  component: () => (
    <ToolPage id="sign-pdf">
      <SignPdf />
    </ToolPage>
  ),
});
