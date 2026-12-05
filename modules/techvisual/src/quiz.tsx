import { useId, useState } from "react";
import { Button } from "@platform/ui";

export interface Question { id: string; prompt: string; options: string[]; answer: number; explain: string }

export function scoreQuiz(qs: Question[], answers: Record<string, number>): { correct: number; total: number; pct: number } {
  const correct = qs.filter((q) => answers[q.id] === q.answer).length;
  return { correct, total: qs.length, pct: qs.length ? Math.round((correct / qs.length) * 100) : 0 };
}

/** Multiple-choice quiz: answer everything, then check; explanations shown after checking. */
export function Quiz({ title, questions, onScore }: { title: string; questions: Question[]; onScore?: (s: { correct: number; total: number; pct: number }) => void }) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [checked, setChecked] = useState(false);
  const uid = useId();
  const all = questions.every((q) => answers[q.id] !== undefined);
  const s = scoreQuiz(questions, answers);
  return (
    <section aria-label={title} className="space-y-4 rounded-2xl border bg-card p-4">
      <h3 className="font-semibold">{title}</h3>
      <ol className="space-y-4">
        {questions.map((q, i) => (
          <li key={q.id}>
            <fieldset className="space-y-1">
              <legend className="font-medium">{i + 1}. {q.prompt}</legend>
              {q.options.map((o, j) => {
                const right = checked && j === q.answer, wrong = checked && answers[q.id] === j && j !== q.answer;
                return (
                  <label key={j} className={`flex items-start gap-2 rounded px-2 py-1 text-sm ${right ? "bg-emerald-100 dark:bg-emerald-950" : wrong ? "bg-red-100 dark:bg-red-950" : ""}`}>
                    <input type="radio" name={`${uid}-${q.id}`} className="mt-0.5 accent-[var(--primary)]" disabled={checked} checked={answers[q.id] === j} onChange={() => setAnswers({ ...answers, [q.id]: j })} />
                    <span>{o}{right && <span className="sr-only"> (correct answer)</span>}{wrong && <span className="sr-only"> (your answer, incorrect)</span>}</span>
                  </label>
                );
              })}
              {checked && <p className="text-sm text-muted-foreground">{answers[q.id] === q.answer ? "Correct. " : "Not quite. "}{q.explain}</p>}
            </fieldset>
          </li>
        ))}
      </ol>
      {checked ? (
        <div className="flex flex-wrap items-center gap-3">
          <p role="status" className="font-medium">Score: {s.correct} of {s.total} ({s.pct}%)</p>
          <Button onClick={() => { setAnswers({}); setChecked(false); }}>Try again</Button>
        </div>
      ) : (
        <Button variant="primary" disabled={!all} onClick={() => { setChecked(true); onScore?.(s); }}>Check answers</Button>
      )}
      {!all && !checked && <p className="text-xs text-muted-foreground">Answer every question to check.</p>}
    </section>
  );
}
