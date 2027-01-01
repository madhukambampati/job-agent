import { useState } from "react";
import { useSettledOperation, useToolLocale, useToolText } from "@platform/ui";
import { LocaleNumberField } from "@platform/ui/locale-number";
import { parseCanonicalNumber } from "@platform/i18n/numbers";
import { applyChange, change, percentOf, reverse, whatPercent } from "./engine";

interface RowProps {
  title: string;
  first: [label: string, initial: string];
  second: [label: string, initial: string];
  calculate: (a: number, b: number) => number | null;
  suffix?: string;
  undefinedReason?: string;
}

function Row({ title, first, second, calculate, suffix = "", undefinedReason }: RowProps) {
  const { locale } = useToolLocale();
  const tx = useToolText();
  const [a, setA] = useState(first[1]), [b, setB] = useState(second[1]);
  const x = parseCanonicalNumber(a), y = parseCanonicalNumber(b);
  const result = x === null || y === null ? null : calculate(x, y);
  const operation = useSettledOperation(x === null || y === null ? null : Number.isFinite(result) ? "success" : "failure");
  const invalid = tx("Enter a number, for example 1200 or 12.5.");
  return (
    <section aria-label={title} onChangeCapture={() => operation.change()} className="space-y-2 rounded-2xl border bg-card p-4">
      <h2 className="font-semibold">{title}</h2>
      <div className="grid items-end gap-3 sm:grid-cols-3">
        <LocaleNumberField label={first[0]} value={a} onChange={setA} error={a.trim() && x === null ? invalid : undefined} />
        <LocaleNumberField label={second[0]} value={b} onChange={setB} error={b.trim() && y === null ? invalid : undefined} />
        <output className="pb-2 text-xl font-semibold tabular-nums" aria-label={`${title} result`}>
          {result === null || !Number.isFinite(result) ? "—" : Number(result.toPrecision(12)).toLocaleString(locale, { maximumFractionDigits: 6 }) + suffix}
        </output>
      </div>
      {x !== null && y !== null && (result === null || !Number.isFinite(result)) && (
        <p role="status" className="text-sm text-muted-foreground">
          {result === null ? undefinedReason : "This result is too large to display."}
        </p>
      )}
    </section>
  );
}

/** The common percentage questions, each answered as you type. */
export default function PercentageCalculator() {
  return (
    <div className="space-y-4">
      <Row title="What is X% of Y?" first={["Percent", "15"]} second={["Of", "200"]} calculate={percentOf} />
      <Row title="X is what percent of Y?" first={["Value", "30"]} second={["Of total", "200"]} calculate={whatPercent} suffix="%" undefinedReason="The total must be nonzero to calculate a percentage." />
      <Row title="Percentage change from X to Y" first={["From", "80"]} second={["To", "100"]} calculate={change} suffix="%" undefinedReason="Percentage change is undefined when the starting value is zero." />
      <Row title="Increase or decrease X by Y%" first={["Value", "200"]} second={["Percent (negative to decrease)", "-10"]} calculate={applyChange} />
      <Row title="Original value before a Y% change" first={["Value after the change", "110"]} second={["Percent change", "10"]} calculate={reverse} undefinedReason="A 100% decrease always gives zero. The original value cannot be recovered." />
      <p className="text-xs text-muted-foreground">Percentage change is measured against the starting value. A change from 10% to 12% is 2 percentage points but a 20% increase.</p>
    </div>
  );
}
