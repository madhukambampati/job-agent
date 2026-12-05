import { createFileRoute } from "@tanstack/react-router";
import Flashcards from "@platform/student-tools/flashcards";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/flashcards")({
  component: () => (
    <ToolPage id="flashcards">
      <Flashcards />
    </ToolPage>
  ),
});
