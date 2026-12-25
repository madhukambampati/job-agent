import { createFileRoute } from "@tanstack/react-router";
import TypingTest from "@platform/everyday-tools/typing-test";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/typing-speed-test")({
  component: () => <ToolPage id="typing-speed-test"><TypingTest /></ToolPage>,
});
