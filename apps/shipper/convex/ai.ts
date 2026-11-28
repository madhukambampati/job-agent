"use node";
import { action } from "./_generated/server";
import { v } from "convex/values";

const MODEL = "gpt-6.2-sol";

async function complete(messages: { role: "system" | "user" | "assistant"; content: string }[], maxTokens = 4000) {
  const url = process.env.SHIPPER_AI_URL;
  const token = process.env.SHIPPER_AI_TOKEN;
  if (!url || !token) throw new Error("AI is not configured for this project.");
  const res = await fetch(`${url}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shipper-Token": token },
    body: JSON.stringify({ model: MODEL, messages, max_tokens: maxTokens, temperature: 0.3 }),
  });
  if (res.status === 402) throw new Error("Out of Shipper Cloud credits. Add credits to keep using AI writing.");
  if (res.status === 429) throw new Error("The AI is busy right now. Try again in a moment.");
  if (!res.ok) throw new Error(`AI request failed (${res.status}).`);
  const data = await res.json();
  const choice = data.choices?.[0];
  return { content: String(choice?.message?.content ?? ""), truncated: choice?.finish_reason === "length" };
}

function parseJson(raw: string): unknown {
  const s = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start < 0 || end < start) return null;
  try {
    return JSON.parse(s.slice(start, end + 1));
  } catch {
    return null;
  }
}

/** Numbers and percentages in the draft that never appear in the source résumé. */
function ungrounded(draft: string, source: string): string[] {
  const src = source.toLowerCase();
  const out: string[] = [];
  for (const line of draft.split("\n")) {
    const nums: string[] = line.match(/\d[\d,.]*%?/g) ?? [];
    const bad = nums.map((n) => n.replace(/[.,]$/, "")).filter((n) => n.length > 0 && !src.includes(n.toLowerCase()));
    if (bad.length) out.push(line.trim());
  }
  return out;
}

const SYSTEM = `You are a careful career writer. You rewrite a candidate's résumé and write a short cover note for ONE specific job.
Hard rules:
- Use ONLY facts in the candidate's résumé. Never invent employers, titles, dates, degrees, tools, metrics, or numbers.
- Every number you write must appear verbatim in the résumé.
- You may rephrase, reorder, cut, and emphasize existing experience to match the job.
- Do NOT claim any skill listed under "Missing from résumé". You may mention eagerness to learn at most once in the cover note, without claiming experience.
- Résumé: plain text, header line with name and contact as in source, then SUMMARY, EXPERIENCE (most relevant first, bullet lines starting with "• "), and SKILLS sections. Keep it to roughly one page.
- Cover note: 120-200 words, plain text, greeting to the company team, 2-3 short paragraphs citing concrete résumé evidence, sign-off with the candidate's name.
Return JSON only: {"resume": "...", "cover": "..."}`;

export const tailorApplication = action({
  args: {
    resumeText: v.string(),
    job: v.object({
      title: v.string(),
      company: v.string(),
      location: v.string(),
      summary: v.string(),
      required: v.array(v.string()),
      niceToHave: v.array(v.string()),
    }),
    missing: v.array(v.string()),
    candidateLocation: v.string(),
  },
  handler: async (_ctx, args) => {
    const resumeText = args.resumeText.slice(0, 24000);
    if (resumeText.trim().length < 100) throw new Error("Your résumé text is too short to tailor.");
    const user = `JOB
Title: ${args.job.title}
Company: ${args.job.company}
Location: ${args.job.location}
About the role: ${args.job.summary.slice(0, 3000)}
Required: ${args.job.required.join(", ") || "not listed"}
Nice to have: ${args.job.niceToHave.join(", ") || "not listed"}
Missing from résumé: ${args.missing.join(", ") || "none"}
Candidate is based in: ${args.candidateLocation || "not given"}

CANDIDATE RÉSUMÉ (source of truth)
"""
${resumeText}
"""`;
    const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
      { role: "system", content: SYSTEM },
      { role: "user", content: user },
    ];
    let lastProblem = "";
    for (let attempt = 0; attempt < 3; attempt++) {
      const { content, truncated } = await complete(messages, attempt === 0 ? 4000 : 6000);
      const parsed = parseJson(content) as { resume?: unknown; cover?: unknown } | null;
      if (truncated || !parsed || typeof parsed.resume !== "string" || typeof parsed.cover !== "string" || parsed.resume.length < 200 || parsed.cover.length < 80) {
        lastProblem = "The AI returned an incomplete response.";
        messages.push({ role: "assistant", content: content.slice(0, 2000) }, { role: "user", content: "That was not valid or complete JSON with both fields. Return the full JSON object only." });
        continue;
      }
      const flagged = [...ungrounded(parsed.resume, resumeText), ...ungrounded(parsed.cover, resumeText)];
      if (flagged.length && attempt < 2) {
        lastProblem = "The draft included numbers not found in your résumé.";
        messages.push(
          { role: "assistant", content },
          { role: "user", content: `These lines contain numbers that are not in the résumé. Remove or correct them using only résumé facts, then return the full JSON again:\n${flagged.slice(0, 8).join("\n")}` },
        );
        continue;
      }
      return { resume: parsed.resume.trim(), cover: parsed.cover.trim(), flagged, model: MODEL };
    }
    throw new Error(`${lastProblem || "AI writing failed."} Please try again.`);
  },
});
