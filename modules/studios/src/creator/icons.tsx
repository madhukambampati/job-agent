const icons={
  search:"M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
  grid:"M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  list:"M4 5h2m4 0h10M4 12h2m4 0h10M4 19h2m4 0h10",
  heart:"M12 20C2 13 2 10 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 2 0 5-10 12Z",
  play:"M6 4l13 8-13 8Z", pause:"M7 4h3v16H7zM14 4h3v16h-3z",
  next:"M5 12h14M13 6l6 6-6 6",prev:"M5 12h14M11 6l-6 6 6 6",
  edit:"M4 16 16 4l4 4L8 20l-5 1Z M13 7l4 4",
  copy:"M9 9h11v12H9zM5 15H3V3h12v2",
  close:"M5 5l14 14M19 5 5 19",
  spark:"M9 4c0 5-3 8-7 8 4 0 7 3 7 8 0-5 3-8 7-8-4 0-7-3-7-8Zm10-2v6m-3-3h6m-3 11v4m-2-2h4",
  filter:"M3 6h8m4 0h6M3 18h3m4 0h11M3 12h12m4 0h2M11 4v4m6 2v4M8 16v4",
  reel:"M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM4 8h16M9 2l3 6m2-6 3 6M10 12l5 3-5 3Z"
};
export function Icon({name,fill=false}:{name:keyof typeof icons;fill?:boolean}) {
 return <svg width="18" height="18" className="shrink-0" aria-hidden="true" viewBox="0 0 24 24" fill={fill?"currentColor":"none"} stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]}/></svg>;
}
