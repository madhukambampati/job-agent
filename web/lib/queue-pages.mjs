// Keep waiting applications in view. Rotate the spare page budget after
// successful scans only. The cursor is transient and contains no profile data.
export function queuePages(paths,priority,offset=0) {
  const ordered=[...new Set(paths)];
  const pinned=ordered.filter(path=>priority.has(path));
  const rest=ordered.filter(path=>!priority.has(path));
  const room=Math.max(0,5-pinned.length);
  if(rest.length<=room) return {pages:[...pinned,...rest].slice(0,5),next:0};
  const start=offset%rest.length;
  return {pages:[...pinned.slice(0,5),...rest.slice(start).concat(rest.slice(0,start)).slice(0,room)],
    next:(start+room)%rest.length};
}
