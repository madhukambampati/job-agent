import { beginToolOperation } from "@platform/core";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button, downloadFile, inputClass, readTextFile, useOfflineEditor, useRememberedFields } from "@platform/ui";
import { BOX_DAYS, cardsToTsv, dueCards, parseCards, review, type Card } from "../engine";
import { cardStorage } from "../card-storage";
import { card as cardCls } from "../ui";

let n = 0;
const newId = () => globalThis.crypto?.randomUUID?.() ?? `c${Date.now().toString(36)}${(n++).toString(36)}`;

/** Flashcards with spaced repetition (Leitner boxes). Cards stay on this device only if you ask. */
export default function Flashcards() {
  useOfflineEditor();
  const { data: { cards }, remember, setRemember, edit, warning } = useRememberedFields({
    records: cardStorage(), flag: "student.cards.remember", keys: { cards: "student.cards" }, initial: { cards: [] as Card[] },
  });
  // Verify the last new card reached the rendered deck. These temporary local
  // IDs never cross the analytics boundary. Edits, flips and reviews are ignored.
  const additions = useRef(new Map<string, ReturnType<typeof beginToolOperation>>());
  useLayoutEffect(() => {
    if (!additions.current.size) return;
    for (const card of cards) additions.current.get(card.id)?.success();
    additions.current.clear();
  }, [cards]);
  const setCards = (change: (latest: Card[]) => Card[]) => edit(p => ({ cards: change(p.cards) }));
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [includeSchedule, setIncludeSchedule] = useState(true);
  const [paste, setPaste] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [studying, setStudying] = useState(false);
  const [revealedId, setRevealedId] = useState<string | null>(null);
  const [clock, setClock] = useState(Date.now());
  const [editing, setEditing] = useState<Card | null>(null);
  const frontRef = useRef<HTMLTextAreaElement>(null);
  const due = useMemo(() => dueCards(cards, clock), [cards, clock]);
  const current = studying ? due[0] : undefined;
  const flipped = current?.id === revealedId;

  if (editing && !cards.some(card => card.id === editing.id)) {
    setEditing(null);
    if (front === editing.front) setFront("");
    if (back === editing.back) setBack("");
    setNotice("The card being edited was removed in another tab.");
  }

  const add = () => {
    if (!front.trim() || !back.trim()) return;
    // Editing keeps the card's box and due date: fixing a typo shouldn't reset its progress.
    if (editing) {
      const unchanged = (c: Card) => c.id === editing.id && c.front === editing.front && c.back === editing.back;
      if (!cards.some(unchanged)) {
        setNotice("This card changed in another tab. Review both versions before adding your draft as a new card.");
        setEditing(null);
        return;
      }
      edit(p => !p.cards.some(unchanged) ? p : {
        cards: p.cards.map(c => c.id === editing.id ? { ...c, front: front.trim(), back: back.trim() } : c),
      });
      setNotice("Card updated.");
    } else {
      const card = { id: newId(), front: front.trim(), back: back.trim(), box: 0, due: 0 };
      const operation = beginToolOperation();
      if (operation.active) additions.current.set(card.id, operation);
      setCards(latest => [...latest, card]);
    }
    setFront(""); setBack(""); setEditing(null);
  };
  const startEdit = (c: Card) => {
    setEditing(c); setFront(c.front); setBack(c.back); setNotice(null);
    frontRef.current?.focus();
    frontRef.current?.scrollIntoView({ block: "center" });
  };
  const cancelEdit = () => { setEditing(null); setFront(""); setBack(""); };
  const importText = (text: string, operation = beginToolOperation()) => {
    const r = parseCards(text, newId);
    if (cards.length + r.cards.length > 5000) {
      operation.failure();
      setNotice("Import would exceed the 5,000 card limit. Nothing was added.");
      return;
    }
    const last = r.cards.at(-1);
    if (!last) operation.failure();
    else if (operation.active && !r.bad.length) additions.current.set(last.id, operation);
    setCards(latest => [...latest, ...r.cards].slice(0, 5000));
    setClock(Date.now());
    setNotice(`Added ${r.cards.length} card${r.cards.length === 1 ? "" : "s"}.${r.bad.length ? ` Skipped line${r.bad.length === 1 ? "" : "s"} ${r.bad.slice(0, 10).join(", ")}${r.bad.length > 10 ? "…" : ""} (check the question, answer and any review schedule).` : ""}`);
  };
  const answer = (ok: boolean) => {
    if (!current || !flipped) return;
    const now = Date.now();
    setCards(latest => latest.map((c) => (c.id === current.id ? review(c, ok, now) : c)));
    setRevealedId(null);
    setClock(Date.now());
  };

  return (
    <div className="space-y-4">
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        <span>Remember my cards on this device <span className="block text-xs text-muted-foreground">Off by default: cards are lost when you close the tab. Turning it off deletes the saved copy.</span></span>
      </label>
      {warning && <p role="alert">{warning}</p>}
      <section aria-labelledby="study" className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="study" className="font-semibold">Study</h2>
          <p className="text-sm text-muted-foreground">{cards.length} card{cards.length === 1 ? "" : "s"} · {due.length} due now</p>
        </div>
        {!studying ? (
          <Button variant="primary" disabled={!due.length} onClick={() => { setClock(Date.now()); setStudying(true); setRevealedId(null); }}>Study {due.length} due card{due.length === 1 ? "" : "s"}</Button>
        ) : current ? (
          <div className="space-y-3">
            <button type="button" onClick={() => setRevealedId(flipped ? null : current.id)} aria-label={flipped ? "Show the question" : "Show the answer"} className="block min-h-32 w-full rounded-xl border bg-background p-6 text-center text-lg">
              <span className="block text-xs text-muted-foreground">{flipped ? "Answer" : "Question"} · box {current.box + 1}</span>
              <span className="mt-2 block whitespace-pre-wrap" aria-live="polite">{flipped ? current.back : current.front}</span>
            </button>
            {flipped && <div className="flex gap-2"><Button onClick={() => answer(false)}>I got it wrong</Button><Button variant="primary" onClick={() => answer(true)}>I got it right</Button></div>}
          </div>
        ) : (
          <div className="space-y-2"><p>All due cards done. Right answers come back after {BOX_DAYS.slice(1).join(", ")} days as you keep getting them right.</p><Button onClick={() => setStudying(false)}>Back</Button></div>
        )}
      </section>
      <section aria-labelledby="add" className={cardCls}>
        <h2 id="add" className="font-semibold">{editing ? "Edit card" : "Add cards"}</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-xs text-muted-foreground">Front (question)<textarea ref={frontRef} rows={2} className={inputClass} value={front} onChange={(e) => setFront(e.target.value)} maxLength={1000} /></label>
          <label className="text-xs text-muted-foreground">Back (answer)<textarea rows={2} className={inputClass} value={back} onChange={(e) => setBack(e.target.value)} maxLength={4000} /></label>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={add} disabled={!front.trim() || !back.trim() || (!editing && cards.length >= 5000)}>{editing ? "Save changes" : "Add card"}</Button>
          {editing && <Button onClick={cancelEdit}>Cancel</Button>}
        </div>
        <label className="block text-xs text-muted-foreground">Or paste many: one card per line, "front, back" or front and back separated by a tab
          <textarea rows={3} className={inputClass} value={paste} onChange={(e) => setPaste(e.target.value)} />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => { importText(paste); setPaste(""); }} disabled={!paste.trim()}>Add pasted cards</Button>
          <label className="inline-flex cursor-pointer items-center rounded-lg border bg-card px-3 py-2 text-sm font-medium hover:bg-muted">Import file (.txt, .csv, .tsv)
            <input type="file" accept=".txt,.csv,.tsv,text/plain,text/csv" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
              const operation = beginToolOperation();
              try { importText(await readTextFile(f, 2_000_000), operation); }
              catch (err) { operation.failure(); setNotice(err instanceof Error ? err.message : "That file couldn't be read."); }
             }} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={includeSchedule} onChange={e => setIncludeSchedule(e.target.checked)} />
            Include review boxes and due dates
          </label>
          <Button onClick={() => downloadFile("flashcards.tsv", cardsToTsv(cards, includeSchedule), "text/tab-separated-values;charset=utf-8")} disabled={!cards.length}>Export (.tsv)</Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Importing adds cards to your deck. Keep the schedule to restore progress. Without it, question and answer pairs start in box 1 and are due immediately.
        </p>
        {notice && <p role="status" className="text-sm">{notice}</p>}
      </section>
      {cards.length > 0 && (
        <section aria-labelledby="all" className={cardCls}>
          <h2 id="all" className="font-semibold">All cards</h2>
          <ul className="max-h-72 space-y-1 overflow-y-auto text-sm" aria-label="Cards" tabIndex={0}>
            {cards.map((c) => (
              <li key={c.id} className="flex items-start justify-between gap-2 border-t pt-1">
                <span><strong>{c.front}</strong> — {c.back} <span className="text-xs text-muted-foreground">(box {c.box + 1})</span></span>
                <span className="flex shrink-0 gap-1">
                  <Button variant="ghost" aria-label={`Edit card ${c.front.slice(0, 40)}`} onClick={() => startEdit(c)}>Edit</Button>
                  <Button variant="ghost" aria-label={`Delete card ${c.front.slice(0, 40)}`} onClick={() => { setCards(latest => latest.filter((x) => x.id !== c.id)); if (editing?.id === c.id) cancelEdit(); }}>×</Button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
