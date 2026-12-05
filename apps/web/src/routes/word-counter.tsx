import { createFileRoute } from "@tanstack/react-router";
import WordCounter from "@platform/everyday-tools/word-counter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/word-counter")({
  component: () => (
    <ToolPage id="word-counter">
      <WordCounter />
    </ToolPage>
  ),
});
