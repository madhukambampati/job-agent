import { createFileRoute } from "@tanstack/react-router";
import CreatorHub from "@platform/studios/creator";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/creator-hub")({
  component: () => <ToolPage id="creator-hub"><CreatorHub /></ToolPage>,
});
