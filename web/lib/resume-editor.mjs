const standardHeading = /^(?:(?:professional |career )?summary|(?:work |professional )?experience|employment history|(?:technical |core )?skills|education(?: and training)?|certifications|(?:(?:selected|personal|side|technical|key|software|engineering|ai|data|open[- ]source|academic|relevant)(?: (?:&|and))? ){0,3}projects|achievements|volunteering|languages)\s*:?$/i;

export function splitResume(text) {
  const lines = text.split('\n');
  const blocks = [{ heading:'Header', lines:[] }];
  for (const line of lines) {
    const candidate = line.trim();
    const previous = blocks.at(-1);
    const heading = standardHeading.test(candidate)
      || (/^[\p{Lu}][\p{Lu} /&-]{2,48}$/u.test(candidate) && previous.lines.at(-1) === '');
    if (heading) blocks.push({ heading:candidate.replace(/:$/, ''), lines:[line] });
    else previous.lines.push(line);
  }
  return blocks;
}

export function reorderResume(text, index, direction) {
  const blocks = splitResume(text);
  const target = index + direction;
  if (index <= 0 || target <= 0 || index >= blocks.length || target >= blocks.length || ![-1,1].includes(direction)) return text;
  [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
  return blocks.map((block, position) => {
    const content = block.lines.join('\n');
    return position === 0 ? content.trimEnd() : content.trim();
  }).filter(Boolean).join('\n\n');
}
