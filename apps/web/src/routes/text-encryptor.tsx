import { createFileRoute } from "@tanstack/react-router";
import TextTool from "@platform/dev-tools/tool";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/text-encryptor")({
  component: () => (
    <ToolPage id="text-encryptor">
      <TextTool id="text-encryptor" />
    </ToolPage>
  ),
});
