import { useState } from "react";
import { useLocale } from "@platform/i18n/react";
import { Button, useToolText } from "@platform/ui";
import { Icon } from "./icons";
import { today, validDay, type Post } from "./model";

function shift(first:string, by:number) {
  const date=new Date(first);
  date.setUTCMonth(date.getUTCMonth()+by);
  return date.toISOString().split("T")[0];
}

/** Dates are calendar labels. UTC formatting prevents a device offset changing the selected day. */
export function Month({posts,value,pick}:{posts:Post[];value:string;pick:(day:string)=>void}) {
  const {locale}=useLocale(), tx=useToolText();
  const [first,set]=useState(()=>(validDay(value)?value:today()).slice(0,7)+"-01");
  const start=new Date(first);
  const total=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0)).getUTCDate();
  const pad=(start.getUTCDay()+6)%7;
  const date=(config:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat(locale,{calendar:"gregory",timeZone:"UTC",...config});
  const label=date({dateStyle:"long"}), week=date({weekday:"short"}), digits=new Intl.NumberFormat(locale);
  const count=new Map<string,number>();
  for(const post of posts)count.set(post.day,(count.get(post.day)??0)+1);
  const change=(d:number)=>{const s=shift(first,d);if(validDay(s))set(s);};
  return <section className="space-y-2 rounded-2xl border bg-card p-2 sm:p-4" aria-label={tx("Monthly calendar")}>
    <div className="flex flex-wrap items-center gap-2">
      <h3 className="me-auto px-1 font-semibold" aria-live="polite">{date({month:"long",year:"numeric"}).format(start)}</h3>
      <Button onClick={()=>{set(today().slice(0,7)+"-01");pick(today());}}>{tx("Today")}</Button>
      <Button aria-label={tx("Previous month")} disabled={first==="1000-01-01"} onClick={()=>change(-1)}><Icon name={locale==="ar"?"next":"prev"}/></Button>
      <Button aria-label={tx("Next month")} disabled={first==="9999-12-01"} onClick={()=>change(1)}><Icon name={locale==="ar"?"prev":"next"}/></Button>
    </div>
    <div className="grid grid-cols-7 gap-1 text-center text-xs">
      {Array.from({length:7},(_,i)=><span key={i} className="py-1 text-muted-foreground">{week.format(Date.UTC(2024,0,1+i))}</span>)}
      {Array.from({length:total},(_,i)=>{
        const day=first.slice(0,8)+String(i+1).padStart(2,"0"), n=count.get(day)??0;
        return <button key={day} type="button" style={i===0?{gridColumnStart:pad+1}:undefined} aria-pressed={day===value}
          aria-label={label.format(new Date(day))+(n?" · "+(n===1 ? tx("1 planned post") : tx("{count} planned posts",{count:n})):"")}
          className="flex min-h-11 cursor-pointer flex-wrap items-center justify-center gap-1 rounded-lg border text-sm font-semibold hover:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
          onClick={()=>pick(day)}>
          {digits.format(i+1)}
          {n>0&&<span className="rounded-full bg-[#F59E0B] px-1.5 text-xs text-[#0F2040]">{digits.format(n)}</span>}
        </button>;
      })}
    </div>
    <p className="p-1 text-sm text-muted-foreground">{tx("Choose a day for your post. Amber numbers show planned posts.")}</p>
  </section>;
}
