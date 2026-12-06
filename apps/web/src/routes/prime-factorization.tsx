import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/prime-factorization")({
  component: () => (
    <ToolPage id="prime-factorization">
      <TextTool id="prime-factorization" />
    </ToolPage>
  ),
});
