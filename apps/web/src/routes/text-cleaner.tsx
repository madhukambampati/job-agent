import { createFileRoute } from "@tanstack/react-router";
import TextCleaner from "@platform/everyday-tools/text-cleaner";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/text-cleaner")({
  component: () => (
    <ToolPage id="text-cleaner">
      <TextCleaner />
    </ToolPage>
  ),
});
