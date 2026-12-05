import { createFileRoute } from "@tanstack/react-router";
import MarkdownEditor from "@platform/everyday-tools/markdown";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/markdown-editor")({
  component: () => (
    <ToolPage id="markdown-editor">
      <MarkdownEditor />
    </ToolPage>
  ),
});
