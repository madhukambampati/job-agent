import { createFileRoute } from "@tanstack/react-router";
import PaperMaker from "@platform/file-center/papers";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/rent-receipt-generator")({
  component: () => <ToolPage id="rent-receipt-generator"><PaperMaker id="rent-receipt-generator" /></ToolPage>,
});
