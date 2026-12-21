interface Selection {
  id: number;
  file: Pick<File, "name" | "size">;
  digest?: string;
}

/** Browser file pickers do not identify the original path. Keep every match
 * visible but count each name only once per content group in the estimate. */
export function duplicateSummary(items: readonly Selection[]) {
  const byContent = new Map<string, Selection[]>();
  for (const item of items) {
    if (!item.digest) continue;
    const key = item.file.size + "-" + item.digest;
    const group = byContent.get(key);
    if (group) group.push(item);
    else byContent.set(key, [item]);
  }

  const matches: { members: Selection[]; possibleRepeat: boolean }[] = [];
  let estimatedBytes = 0;
  for (const members of byContent.values()) {
    if (members.length < 2) continue;
    const names = new Set(members.map(item => item.file.name.normalize()));
    estimatedBytes += members[0].file.size * (names.size - 1);
    matches.push({ members, possibleRepeat: names.size < members.length });
  }
  return { matches, estimatedBytes };
}
