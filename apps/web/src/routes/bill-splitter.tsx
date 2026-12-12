import { createFileRoute } from "@tanstack/react-router";
import BillSplitter from "@platform/finance-tools/bill-splitter";
import { FinancialTool } from "@/components/FinancialTool";

export const Route = createFileRoute("/bill-splitter")({
  component: () => (
    <FinancialTool id="bill-splitter">
      <BillSplitter />
    </FinancialTool>
  ),
});
