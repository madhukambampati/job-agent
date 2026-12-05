import { createFileRoute } from "@tanstack/react-router";
import PlaygroundPage from "@platform/techvisual/playground-page";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/code-playground")({
  component: () => (
    <ToolPage id="code-playground">
      <PlaygroundPage />
    </ToolPage>
  ),
});
