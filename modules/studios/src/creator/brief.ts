import type { useToolText } from "@platform/ui";
import { hooks, niches, platforms, type Hook, type Niche } from "./library";
import { filterHooks } from "./model";

export type Translate = ReturnType<typeof useToolText>;
export const goals = ["Demonstrate","Teach","Tell a story","Invite replies"] as const;
export const tones = ["Curious","Friendly","Playful","Direct"] as const;
export const industries = Object.keys(niches) as Niche[];
export type Brief = { niche:Niche; product:string; audience:string; goal:Hook[3]; platform:typeof platforms[number] };
export const initialBrief:Brief={niche:"product",product:"",audience:"",goal:"Demonstrate",platform:platforms[0]};

const guides = {
  Demonstrate:["The viewer can check the result on screen.", "A side-by-side test", "Show both versions from the same angle.", "What should I test next?"],
  Teach:["A specific question gives viewers a reason to follow each step.", "A short tutorial", "Show the step people often miss.", "Save this for your next attempt."],
  "Tell a story":["A change of plan sets up a reveal.", "A personal story", "Show what changed and what caused it.", "Has this happened to you?"],
  "Invite replies":["A concrete choice makes it easy to answer.", "A community poll", "Give each option equal time on screen.", "Which would you choose, and why?"],
} as const;

export function guide(h: Hook, tx:Translate) {
  const [why,use,shot,cta]=guides[h[3]];
  return {why:tx(why), use:tx(use), shot:tx(shot), cta:tx(cta)};
}
export function ideas(b:Brief, tx:Translate) {
  const prompts = {
    Demonstrate:"Show {audience} how {product} performs in a real task. Include one limitation.",
    Teach:"Teach {audience} one overlooked step when using {product}.",
    "Tell a story":"Tell {audience} what changed between your first and latest attempt with {product}.",
    "Invite replies":"Ask {audience} to choose between two ways to use {product}.",
  };
  return [tx(prompts[b.goal],b),tx(niches[b.niche][2]),tx("Answer a question from {audience} about {product} with a close-up.",b)];
}
export function brandScript(b:Brief, idea:string, line:string, tx:Translate) {
  const directions = {
    Instagram:"Show the result first, then replay the key step.",
    TikTok:"Start in the middle of the action. Cut to the reaction.",
    "YouTube Shorts":"Repeat the question, then show the answer in one take.",
    Facebook:"Add a readable summary for people watching without sound.",
  };
  return [line,tx("For {audience}, here’s a closer look at {product}.", b),[idea,tx(directions[b.platform])].filter(Boolean).join(" "),tx(guides[b.goal][3])];
}

export function matchHooks(b:Brief,tx:Translate) {
  const words:string[] = (b.audience+" "+b.product).toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const score=(h:Hook)=>words.reduce((n,w)=>n+Number(w.length>1 && (h[5]+" "+tx(h[5])).toLowerCase().includes(w)),0);
  return filterHooks("",[b.niche,"",b.goal,b.platform],null,tx).sort((a,b)=>score(b)-score(a));
}

export function discover(query:string, filters:string[], stars:string[]|null, tx:Translate, brief:Brief|null, localOnly:boolean) {
  const priority=brief?matchHooks(brief,tx):[];
  const rank=new Map(priority.map((h,i)=>[h[0],i]));
  const words=query.toLowerCase().trim().split(/\s+/);
  const found=filterHooks("",filters,stars,tx).filter(h=>{
    if (localOnly && tx(h[5])===h[5]) return false;
    const values=[h[5],niches[h[1]][0],h[2],h[3]];
    const haystack=[...values,...values.map(s=>tx(s))].join(" ").toLowerCase();
    return words.every(w=>haystack.includes(w));
  });
  // Keep the first saved ID first, then give every niche a turn before showing the next batch.
  const seen = new Map<Niche,number>();
  const order = new Map(found.map(h=>{
    const index=seen.get(h[1])??0;
    seen.set(h[1],index+1);
    return [h[0],rank.get(h[0])??hooks.length+index];
  }));
  return found.sort((a,b)=>order.get(a[0])!-order.get(b[0])!);
}
