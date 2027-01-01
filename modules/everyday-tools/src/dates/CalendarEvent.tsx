import { beginToolOperation } from "@platform/core";
import { useState } from "react";
import { Button, OutputFile, SendTo, inputClass } from "@platform/ui";
import { initial, makeCalendar, repeatedTimes } from "./calendar";

export default function CalendarEvent() {
  const [data, setData] = useState(initial);
  const [result, setResult] = useState<File | null>(null);
  const [error, setError] = useState("");
  const change = (update: Partial<typeof initial>) => {
    const next = { ...data, ...update };
    const modeChanged = data.allDay !== next.allDay || data.zone !== next.zone;
    if (modeChanged || next.start !== data.start || next.startTime !== data.startTime) next.startOccurrence = "";
    if (modeChanged || next.end !== data.end || next.endTime !== data.endTime) next.endOccurrence = "";
    setError(""); setResult(null); setData(next);
  };
  const create = () => {
    const operation = beginToolOperation();
    try {
      const ics = makeCalendar(data, crypto.randomUUID() + "@toolkit");
      const file = new File([ics], "event.ics", { type: "text/calendar;charset=utf-8" });
      setResult(file);
      if (file.size && ics.endsWith("END:VEVENT\r\nEND:VCALENDAR\r\n")) operation.success();
      else operation.failure();
      setError("");
    } catch (e) { operation.failure(); setResult(null); setError((e as Error).message); }
  };
  const occurrence = (side: "start" | "end") => {
    if (data.allDay || data.zone !== "local") return null;
    const time = side === "start" ? data.startTime : data.endTime;
    const choices = repeatedTimes(data[side], time);
    if (!choices.length) return null;
    const key = side === "start" ? "startOccurrence" : "endOccurrence";
    return <div className="space-y-1">
      <p id={key + "-hint"} className="text-muted-foreground">The clock moves back and {time} occurs twice on this date.</p>
      <label className="block space-y-1"><span>{side === "start" ? "Start occurrence" : "End occurrence"}</span>
        <select aria-describedby={key + "-hint"} className={inputClass} value={data[key]} onChange={e => change({ [key]: e.target.value })}>
          <option value="">Choose first or second</option>
          {choices.map(choice => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
        </select>
      </label>
    </div>;
  };
  const field = (key: "start" | "end" | "title" | "location" | "startTime" | "endTime", label: string, type = "text") =>
    <label className="block min-w-0 space-y-1"><span>{label}</span>
      <input type={type} maxLength={256} value={data[key]} className={inputClass + " min-w-0 max-w-full"} onChange={e => {
        const value = e.target.value;
        change(key === "start" && (!data.end || data.end === data.start) ? { start: value, end: value } : { [key]: value });
      }} /></label>;
  return <div className="space-y-4 text-sm" lang="en">
    <form className="space-y-4 rounded-2xl border bg-card p-4 sm:p-6" onSubmit={e => { e.preventDefault(); create(); }}>
      {field("title", "Event title")}
      <label className="flex items-center gap-2"><input type="checkbox" checked={data.allDay} onChange={e => change({ allDay: e.target.checked })} />All day</label>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0 space-y-3">{field("start", "Start date", "date")}{!data.allDay && field("startTime", "Start time", "time")}{occurrence("start")}</div>
        <div className="min-w-0 space-y-3">{field("end", data.allDay ? "Last day (included)" : "End date", "date")}{!data.allDay && field("endTime", "End time", "time")}{occurrence("end")}</div>
      </div>
      {!data.allDay && <div className="grid gap-3 sm:grid-cols-2">
        <label className="min-w-0 space-y-1"><span>Time zone</span><select className={inputClass} value={data.zone} onChange={e => change({ zone: e.target.value })}>
          <option value="local">Device · {Intl.DateTimeFormat().resolvedOptions().timeZone}</option><option value="utc">UTC</option></select></label>
        <label className="min-w-0 space-y-1"><span>Reminder</span><select className={inputClass} value={data.reminder} onChange={e => change({ reminder: e.target.value })}>
          <option value="">None</option>{[5,15,30,60,1440].map(n => <option key={n} value={n}>{n === 1440 ? "1 day" : n === 60 ? "1 hour" : n + " minutes"} before</option>)}</select></label>
      </div>}
      {field("location", "Location or meeting link (optional)")}
      <label className="block space-y-1"><span>Description (optional)</span>
        <textarea rows={4} maxLength={8000} value={data.description} className={inputClass + " min-h-24"} onChange={e => change({ description: e.target.value })} /></label>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2"><Button variant="primary" type="submit">Create calendar file</Button><Button onClick={() => change(initial)}>Clear</Button></div>
    </form>
    {result && <><OutputFile name={result.name} blob={result} note="Open the downloaded .ics file in your calendar and confirm the event. No invitations have been sent." /><SendTo files={[result]} from="Calendar Event Generator" /></>}
  </div>;
}
