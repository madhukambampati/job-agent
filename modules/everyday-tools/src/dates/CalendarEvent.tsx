import { useState } from "react";
import { Button, OutputFile, SendTo, inputClass } from "@platform/ui";
import { initial, makeCalendar } from "./calendar";

export default function CalendarEvent() {
  const [data, setData] = useState(initial);
  const [result, setResult] = useState<File | null>(null);
  const [error, setError] = useState("");
  const change = (update: Partial<typeof initial>) => {
    setError(""); setResult(null); setData({ ...data, ...update });
  };
  const create = () => {
    try {
      const ics = makeCalendar(data, crypto.randomUUID() + "@toolkit");
      setResult(new File([ics], "event.ics", { type: "text/calendar;charset=utf-8" }));
      setError("");
    } catch (e) { setError((e as Error).message); }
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
        <div className="min-w-0 space-y-3">{field("start", "Start date", "date")}{!data.allDay && field("startTime", "Start time", "time")}</div>
        <div className="min-w-0 space-y-3">{field("end", data.allDay ? "Last day (included)" : "End date", "date")}{!data.allDay && field("endTime", "End time", "time")}</div>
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
