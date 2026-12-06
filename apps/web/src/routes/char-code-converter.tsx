import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/char-code-converter")({
  component: () => (
    <ToolPage id="char-code-converter">
      <TextTool id="char-code-converter" />
    </ToolPage>
  ),
});
