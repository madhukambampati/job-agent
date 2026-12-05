import { createFileRoute } from "@tanstack/react-router";
import BillSplitter from "@platform/finance-tools/bill-splitter";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/bill-splitter")({
  component: () => (
    <ToolPage id="bill-splitter">
      <BillSplitter />
    </ToolPage>
  ),
});
