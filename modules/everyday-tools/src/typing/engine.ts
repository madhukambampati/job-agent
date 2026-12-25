/** Practice passages written for this site. */
export const PASSAGES: Record<string, string[]> = {
  en: ["The morning bus was late, so we walked to the market. My sister bought fresh mangoes, and I carried them home in a cloth bag. By the time we reached our street, the rain had started and everyone was laughing.", "A good letter is short and clear. Say why you are writing in the first line, give the facts in order, and end with what you would like to happen next. Read it once aloud before you send it.", "Water boils faster at the top of a mountain because the air is thinner there. Rice still takes longer to cook, since the water is not as hot. This is why many people in the hills use a pressure cooker."],
  te: ["ఉదయం బస్సు ఆలస్యంగా వచ్చింది. మేము నడుచుకుంటూ మార్కెట్‌కు వెళ్లాము. అక్క మామిడి పండ్లు కొన్నది. ఇంటికి వచ్చేసరికి వాన మొదలైంది."],
  hi: ["सुबह की बस देर से आई, इसलिए हम पैदल बाज़ार गए। दीदी ने ताज़े आम खरीदे। घर पहुँचते ही बारिश शुरू हो गई और सब हँसने लगे।"],
};
const parts = (s: string) => typeof Intl.Segmenter === "function" ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s)].map(x => x.segment) : [...s];
/** Speed counts five characters as a word, and only the characters typed correctly in their place. */
export function score(target: string, typed: string, ms: number) {
  const a = parts(target), b = parts(typed); let right = 0;
  const marks = b.map((c, i) => { const ok = c === a[i]; if (ok) right++; return ok; });
  const minutes = ms / 60000;
  return { marks, letters: a, done: b.length >= a.length, wpm: minutes > 0 ? Math.round(right / 5 / minutes) : 0, accuracy: b.length ? Math.round(right / b.length * 100) : 100 };
}
