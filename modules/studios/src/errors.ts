import { formatMessage } from "@platform/i18n";

/** A known processing error retains its source/variables for the current interface language. */
export class StudioError extends Error {
  constructor(readonly source: string, readonly vars?: Record<string, string | number>) {
    super(formatMessage(source, "en", vars)); this.name = "StudioError";
  }
}
