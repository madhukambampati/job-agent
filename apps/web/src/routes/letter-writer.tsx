import { createFileRoute } from "@tanstack/react-router";
import PaperMaker from "@platform/file-center/papers";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/letter-writer")({
  component: () => <ToolPage id="letter-writer"><PaperMaker id="letter-writer" /></ToolPage>,
});
