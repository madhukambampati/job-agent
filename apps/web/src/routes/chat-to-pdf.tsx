import { createFileRoute } from "@tanstack/react-router";
import ChatToPdf from "@platform/pdf-tools/chat-to-pdf";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/chat-to-pdf")({
  component: () => <ToolPage id="chat-to-pdf"><ChatToPdf /></ToolPage>,
});
