import { beginToolOperation } from "@platform/core";
import { useToolText } from "@platform/ui";
import { useRef, useState } from "react";
import { useOptInStorage } from "@platform/ui";
import { FilePicker } from "@platform/image-tools/ui";
import { describeRequirement, EMPTY_CUSTOM, parseCustom, standardById, summary, validate, type CustomInput, type FileFacts } from "../engine";
import { fileFacts } from "../browser/image";
import { ApprovalNote, CheckList, CustomRequirementForm, SourceNote, StandardPicker } from "../components";

interface Row {
  name: string;
  facts: FileFacts | null;
  error?: string;
}

const MAX_FILES = 20;

/** Checks files against a requirement before you upload them to a form: type, size, pixels, DPI, pages. */
export default function DocumentChecker() {
  const tx = useToolText();
  const [sid, setSid] = useState("custom");
  const [custom, setCustom] = useOptInStorage<CustomInput>("gov.document.custom", EMPTY_CUSTOM, true);
  const [rows, setRows] = useState<Row[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const generation = useRef(0);
  const std = sid === "custom" ? null : standardById(sid)!;
  const { requirement: customReq, errors } = parseCustom(custom, tx);
  const req = std ? std.requirement! : customReq;

  // Decode once per chosen file, then compare the facts with the current form on each edit.
  const run = async (list: File[]) => {
    const operation = beginToolOperation();
    const version = ++generation.current;
    setRows([]);
    const out: Row[] = [];
    for (const f of list) {
      if (version !== generation.current) return;
      try {
        const facts = await fileFacts(f);
        out.push({ name: f.name, facts });
      } catch (e) {
        out.push({ name: f.name, facts: null, error: e instanceof Error ? e.message : "This file could not be read." });
      }
    }
    if (version === generation.current) {
      setRows(out);
      if (out.some(row => !row.facts)) operation.failure();
      else if (out.length && (std || !Object.keys(errors).length)) operation.success();
    }
  };

  return (
    <div className="space-y-4">
      <section aria-labelledby="doc-req" className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 id="doc-req" className="font-semibold">{tx("Requirement")}</h2>
        <StandardPicker value={sid} onChange={setSid} />
        {std ? <SourceNote s={std} /> : (
          <>
            <CustomRequirementForm value={custom} onChange={setCustom} />
            <ApprovalNote />
            {Object.keys(errors).length === 0 && describeRequirement(customReq, tx).length === 0 && <p className="text-sm text-muted-foreground">{tx("Enter at least one value to check against.")}</p>}
          </>
        )}
        {std && <p className="text-sm text-muted-foreground">{describeRequirement(req, tx).join(" · ")}</p>}
      </section>
      <FilePicker
        accept="image/*,.heic,.heif,application/pdf,.pdf"
        label={tx("Choose files to check")}
        hint={tx("Photos, signatures, scans or PDFs. Nothing is uploaded.")}
        onFiles={(f) => {
          const list = f.slice(0, MAX_FILES);
          setNotice(f.length > MAX_FILES ? tx("Only the first {count} files were checked.", { count: MAX_FILES }) : null);
          void run(list);
        }}
      />
      {notice && <p role="alert" className="text-sm text-destructive">{notice}</p>}
      {rows.length > 0 && (std || !Object.keys(errors).length) && (
        <ul aria-label={tx("Checked files")} className="space-y-3">
          {rows.map((r, i) => {
            const checks = r.facts ? validate(req, r.facts, tx) : [];
            return (
            <li key={i} className="space-y-1 rounded-xl border bg-card p-3">
              <p className="font-medium">
                {r.name}
                {checks.length > 0 && <span className={summary(checks) === "pass" ? "ms-2 text-emerald-700 dark:text-emerald-400" : summary(checks) === "fail" ? "ms-2 text-destructive" : "ms-2 text-amber-700 dark:text-amber-400"}>
                  {summary(checks) === "pass" ? tx("Meets the requirement") : summary(checks) === "fail" ? tx("Doesn't meet the requirement") : tx("Partly unknown")}
                </span>}
              </p>
              {r.error && <p role="alert" className="text-sm text-destructive">{tx(r.error)}</p>}
              {r.facts && <p className="text-xs text-muted-foreground">{tx("Detected: {format}, {size}{dimensions}{resolution}{pages}", {
                format: r.facts.kind.toUpperCase(), size: tx("{count} bytes", { count: r.facts.bytes }),
                dimensions: r.facts.width ? `, ${tx("{width} × {height} pixels", { width: r.facts.width, height: r.facts.height! })}` : "",
                resolution: r.facts.dpi ? `, ${tx("{dpi} DPI", { dpi: Math.round(r.facts.dpi) })}` : "",
                pages: r.facts.pages !== null ? `, ${tx(r.facts.pages === 1 ? "{count} page" : "{count} pages", { count: r.facts.pages })}` : "",
              })}</p>}
              {r.facts && <CheckList checks={checks} label={tx("Checks for {name}", { name: r.name })} />}
            </li>
          ); })}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">{tx("The type is detected from the file's content, not its name. Only measurable properties are checked; what the document says is for you to check.")}</p>
    </div>
  );
}
