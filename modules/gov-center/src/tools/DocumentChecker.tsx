import { useRef, useState } from "react";
import { useOptInStorage } from "@platform/ui";
import { FilePicker } from "@platform/image-tools/ui";
import { describeRequirement, EMPTY_CUSTOM, parseCustom, standardById, summary, validate, type Check, type CustomInput, type FileFacts } from "../engine";
import { fileFacts } from "../browser/image";
import { ApprovalNote, CheckList, CustomRequirementForm, SourceNote, StandardPicker } from "../components";

interface Row {
  name: string;
  facts: FileFacts | null;
  checks: Check[];
  error?: string;
}

const MAX_FILES = 20;

/** Checks files against a requirement before you upload them to a form: type, size, pixels, DPI, pages. */
export default function DocumentChecker() {
  const [sid, setSid] = useState("custom");
  const [custom, setCustom] = useOptInStorage<CustomInput>("gov.document.custom", EMPTY_CUSTOM, true);
  const [rows, setRows] = useState<Row[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const generation = useRef(0);
  const std = sid === "custom" ? null : standardById(sid)!;
  const { requirement: customReq, errors } = parseCustom(custom);
  const req = std ? std.requirement! : customReq;

  const run = async (list: File[], r = req) => {
    const version = ++generation.current;
    setRows([]);
    if (sid === "custom" && r === req && Object.keys(errors).length) return;
    const out: Row[] = [];
    for (const f of list) {
      try {
        const facts = await fileFacts(f);
        out.push({ name: f.name, facts, checks: validate(r, facts) });
      } catch (e) {
        out.push({ name: f.name, facts: null, checks: [], error: e instanceof Error ? e.message : "This file couldn't be read." });
      }
    }
    if (version === generation.current) setRows(out);
  };

  return (
    <div className="space-y-4">
      <section aria-labelledby="doc-req" className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 id="doc-req" className="font-semibold">Requirement</h2>
        <StandardPicker value={sid} onChange={(v) => { setSid(v); const s = v === "custom" ? null : standardById(v); if (!s && Object.keys(errors).length) { generation.current++; setRows([]); } else void run(files, s ? s.requirement! : customReq); }} />
        {std ? <SourceNote s={std} /> : (
          <>
            <CustomRequirementForm value={custom} onChange={(v) => { setCustom(v); const p = parseCustom(v); if (!Object.keys(p.errors).length) void run(files, p.requirement); else { generation.current++; setRows([]); } }} />
            <ApprovalNote />
            {Object.keys(errors).length === 0 && describeRequirement(customReq).length === 0 && <p className="text-sm text-muted-foreground">Enter at least one value to check against.</p>}
          </>
        )}
        {std && <p className="text-sm text-muted-foreground">{describeRequirement(req).join(" · ")}</p>}
      </section>
      <FilePicker
        accept="image/*,.heic,.heif,application/pdf,.pdf"
        label="Choose files to check"
        hint="Photos, signatures, scans or PDFs. Nothing is uploaded."
        onFiles={(f) => {
          const list = f.slice(0, MAX_FILES);
          setNotice(f.length > MAX_FILES ? `Only the first ${MAX_FILES} files were checked.` : null);
          setFiles(list);
          void run(list);
        }}
      />
      {notice && <p role="alert" className="text-sm text-destructive">{notice}</p>}
      {rows.length > 0 && (
        <ul aria-label="Checked files" className="space-y-3">
          {rows.map((r) => (
            <li key={r.name} className="space-y-1 rounded-xl border bg-card p-3">
              <p className="font-medium">
                {r.name}
                {r.checks.length > 0 && <span className={summary(r.checks) === "pass" ? "ms-2 text-emerald-700 dark:text-emerald-400" : summary(r.checks) === "fail" ? "ms-2 text-destructive" : "ms-2 text-amber-700 dark:text-amber-400"}>
                  {summary(r.checks) === "pass" ? "Meets the requirement" : summary(r.checks) === "fail" ? "Doesn't meet the requirement" : "Partly unknown"}
                </span>}
              </p>
              {r.error && <p role="alert" className="text-sm text-destructive">{r.error}</p>}
              {r.facts && <p className="text-xs text-muted-foreground">Detected: {r.facts.kind.toUpperCase()}, {r.facts.bytes.toLocaleString()} bytes{r.facts.width ? `, ${r.facts.width} × ${r.facts.height} pixels` : ""}{r.facts.dpi ? `, ${Math.round(r.facts.dpi)} DPI` : ""}{r.facts.pages !== null ? `, ${r.facts.pages} page${r.facts.pages === 1 ? "" : "s"}` : ""}</p>}
              <CheckList checks={r.checks} label={`Checks for ${r.name}`} />
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">The type is detected from the file's content, not its name. Only measurable properties are checked; what the document says is for you to check.</p>
    </div>
  );
}
