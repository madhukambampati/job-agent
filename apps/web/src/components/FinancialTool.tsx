import type { ReactNode } from "react";
import { FinanceProvider } from "@platform/finance-tools/formatting";
import { useLocale } from "@platform/i18n/react";
import { useDefaultCurrency } from "@/lib/preferences";
import { ToolPage } from "@/lib/ToolPage";

export function FinancialTool({ id, children }: { id: string; children: ReactNode }) {
  const { locale } = useLocale(), defaultCurrency = useDefaultCurrency();
  return <ToolPage id={id}><FinanceProvider locale={locale} defaultCurrency={defaultCurrency}>{children}</FinanceProvider></ToolPage>;
}
