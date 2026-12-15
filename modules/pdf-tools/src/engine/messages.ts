import { formatMessage, type Vars } from "@platform/i18n";

export type PdfText = (source: string, vars?: Vars) => string;
export const englishPdfText: PdfText = (source, vars) => formatMessage(source, "en", vars);
