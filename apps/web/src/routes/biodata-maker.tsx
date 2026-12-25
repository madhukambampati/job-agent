import { createFileRoute } from "@tanstack/react-router";
import PaperMaker from "@platform/file-center/papers";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/biodata-maker")({
  component: () => <ToolPage id="biodata-maker"><PaperMaker id="biodata-maker" /></ToolPage>,
});
