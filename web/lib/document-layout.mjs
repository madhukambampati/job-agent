import { splitResume } from './resume-editor.mjs';
import { cleanResumeBullets } from './document-input.mjs';
import { fitWordLayout } from './page-fit.mjs';

const bullet = /^(?:[-–—*]\s+|[•●▪◦‣·]\s*)\S/u;
const contact = /@|https?:\/\/|(?:linkedin|github)\.com\/|\+?\d[\d ().-]{6,}\d/i;
const dateRange = /\b(?:19|20)\d{2}\s*[-–—]\s*(?:\w+\s+)?(?:\d{4}|present|current)\b/i;
const extraSection = /^(?:profil(?: professionnel)?|résumé(?: professionnel)?|compétences(?: techniques)?|expérience(?:s)?(?: professionnelle[s]?)?|formation(?: académique)?|projets|langues|réalisations|profile|objective|professional profile|summary of qualifications|core competencies|areas of expertise|technical expertise|professional skills|technologies|work history|relevant experience|employment|awards|volunteer experience|publications|training|licenses and certifications):?$/i;

// The editable text is authoritative. Style existing lines without synthesizing
// names, headings, bullet markers or other text that the applicant didn't review.
export function documentLayout(text, kind = 'resume') {
  const source = cleanResumeBullets(text).trim();
  const letter = kind === 'letter';
  const blocks = letter ? [{lines:source.split('\n')}] : splitResume(source);
  const rows = [];
  // Lines above "Dear …" are the applicant's own header on the letter.
  const greeting = letter ? blocks[0].lines.findIndex(line => /^(?:dear|hello)\s/i.test(line.trim())) : -1;
  let gap = false;
  for (const block of blocks) {
    for (const [index, line] of block.lines.entries()) {
      const value = line.trim();
      if (!value) { gap = true; continue; }
      let type = 'body';
      if (bullet.test(value)) type = 'bullet';
      else if (letter) {
        if (index < greeting && index < 2) type = contact.test(value) ? 'contact' : index ? 'body' : 'name';
        else if (/^(?:dear|hello)\s/i.test(value) && value.length <= 100) type = 'salutation';
        else if (/^(?:sincerely|yours (?:sincerely|faithfully)|(?:best |kind |warm )?regards|best wishes|respectfully),?$/i.test(value)) type = 'signoff';
      } else if ((block !== blocks[0] && index === 0) || extraSection.test(value)) {
        type = 'heading';
      } else if (block === blocks[0] && index < 6 && value.length <= 200 && contact.test(value) && !dateRange.test(value)) {
        type = 'contact';
      } else if (!rows.length && value.length <= 64 && !/[:|]/.test(value) && !dateRange.test(value)) {
        type = 'name';
      } else if (value.length <= 150 && !/[.!?]$/.test(value) &&
        (bullet.test(block.lines[index + 1]?.trim() ?? '') || dateRange.test(value))) {
        type = 'subheading';
      }
      rows.push({type, text:line, gap});
      gap = false;
    }
  }
  return rows;
}

// Addresses the applicant already wrote become clickable. Anything else,
// including a bare word such as "LinkedIn", stays plain text.
export function textLinks(text) {
  const links = [];
  const pattern = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+|(?:https?:\/\/|www\.)[^\s|<>()]+|\b(?:[a-z]{2,3}\.)?(?:linkedin|github)\.com\/[^\s|<>()]+|\b[a-z\d-]+\.github\.io\b[^\s|<>()]*/giu;
  for (const hit of text.matchAll(pattern)) {
    const value = hit[0].replace(/[.,;:!?'"’”]+$/u,'');
    const url = /^https?:/i.test(value) ? value : value.includes('@') && !value.includes('/') ? 'mailto:' + value : 'https://' + value;
    if (URL.canParse(url)) links.push({start:hit.index,end:hit.index+value.length,text:value,url});
  }
  return links;
}

// Measurements are in points on US Letter. Word stores type in half-points,
// paragraph distances in twips and relative leading in 240ths of a line.
const themes = {
  classic:{
    resume:{ margin:50.4, size:11, leading:1.2 }, letter:{ margin:72, size:11.5, leading:1.35 },
    name:21, heading:12, contact:10, ink:'203348', title:'102D46', accent:'12544E', muted:'465C70',
    rule:'B4CECA', thickness:0.625, section:10, gap:2,
  },
  modern:{
    resume:{ margin:56.16, size:11, leading:1.28 }, letter:{ margin:72, size:11.5, leading:1.4 },
    name:24, heading:12.5, contact:10.5, ink:'213349', title:'193F72', accent:'24589F', muted:'455A74',
    rule:'24589F', thickness:1.5, section:12, gap:2,
  },
  compact:{
    resume:{ margin:37.44, size:10, leading:1.1 }, letter:{ margin:54, size:10.5, leading:1.2 },
    name:17, heading:11, contact:10, ink:'222B35', title:'1F3442', accent:'1F3442', muted:'415362',
    rule:'', thickness:0, section:6, gap:1,
  },
};

function exportLayout(text, kind, template) {
  if (kind !== 'resume' && kind !== 'letter') throw new Error('Unknown document format.');
  if (typeof template !== 'string' || !Object.hasOwn(themes, template)) throw new Error('Choose a supported template.');
  const limit = kind === 'letter' ? 12_000 : 100_000;
  if (typeof text !== 'string' || !text.trim()) throw new Error('Enter your ' + kind + ' first.');
  if (text.length > limit || text.split(/\r\n?|\n/).length > 2_000) {
    throw new Error('Use up to ' + limit + ' characters and 2,000 lines in your ' + kind + '.');
  }
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069\uFFFE\uFFFF\p{Cs}]/u.test(text)) {
    throw new Error('Remove unsupported control characters from your ' + kind + '.');
  }
  const theme = themes[template];
  const { margin, size, leading } = theme[kind];
  const styles = {
    name:{ size:theme.name, bold:true, color:theme.title },
    contact:{ size:theme.contact, color:theme.muted },
    heading:{ size:theme.heading, bold:true, color:theme.accent },
    subheading:{ bold:true, color:theme.title },
    salutation:{ bold:true, color:theme.title },
  };
  const rows = documentLayout(text, kind).map(({type,text,gap}, index, all) => ({
    type, text, ...styles[type], links:['contact','bullet','body'].includes(type) ? textLinks(text) : [],
    keepNext:index < all.length - 1 && ['name','heading','subheading','salutation','signoff'].includes(type),
    // Keep a normal bullet whole instead of splitting it across two pages.
    keepLines:text.length <= (type === 'bullet' ? 480 : 180),
    indent:type === 'bullet' ? 13 : 0,
    before:!index ? 0 : type === 'heading' ? theme.section
      : gap ? (kind === 'letter' ? theme.section : theme.section * 0.55) : type === 'subheading' ? 4 : 0,
    after:type === 'heading' ? theme.section * 0.55 : type === 'name' ? 4 : theme.gap,
    rule:type === 'heading' ? theme.rule : '',
  }));
  if (!rows.length) throw new Error('Enter your ' + kind + ' first.');
  return { kind, rows, margin, size, leading, color:theme.ink, thickness:theme.thickness };
}

export async function renderApplicationDocx(text, kind = 'resume', template = 'classic') {
  const { rows, margin, size, leading, color, thickness, spacing = 1 } = fitWordLayout(exportLayout(text, kind, template));
  // Word multiplies the font's own line height (1.15 for Arial). Letters keep
  // their open spacing. Resumes match the measured PDF layout.
  const line = Math.round((kind === 'resume' ? leading / 1.15 : leading) * 240);
  const { BorderStyle, Document, ExternalHyperlink, HeadingLevel, Packer, Paragraph, TextRun } = await import('docx');
  const runs = row => {
    const run = text => new TextRun({ text, size:row.size ? row.size * 2 : undefined, bold:row.bold, color:row.color });
    const parts = [];
    let end = 0;
    for (const link of row.links) {
      if (link.start > end) parts.push(run(row.text.slice(end, link.start)));
      parts.push(new ExternalHyperlink({ link:link.url, children:[run(link.text)] }));
      end = link.end;
    }
    if (end < row.text.length) parts.push(run(row.text.slice(end)));
    return parts;
  };
  const children = rows.map(row => new Paragraph({
    heading:row.type === 'heading' ? HeadingLevel.HEADING_1 : row.type === 'subheading' ? HeadingLevel.HEADING_2 : undefined,
    keepNext:row.keepNext, keepLines:row.keepLines, widowControl:true,
    border:row.rule ? { bottom:{ style:BorderStyle.SINGLE, color:row.rule, size:thickness * 8, space:2 } } : undefined,
    // Keep literal markers in w:t so plain-text parsers retain each list item.
    indent:row.indent ? { left:row.indent * 20, hanging:row.indent * 20 } : undefined,
    spacing:{ before:Math.round(row.before * spacing * 20), after:Math.round(row.after * spacing * 20), line },
    children:runs(row),
  }));
  const run = { font:'Arial', color, size:size * 2 };
  const edge = Math.round(margin * 20);
  return Packer.toBlob(new Document({
    creator:'AspirantsForYou',
    styles:{ default:{ document:{run}, heading1:{run}, heading2:{run} } },
    sections:[{
      properties:{ page:{
        size:{ width:12240, height:15840 },
        margin:{ top:edge, bottom:edge, left:edge, right:edge },
      } },
      children,
    }],
  }));
}

export async function renderApplicationPdf(text, kind = 'resume', template = 'classic') {
  const layout = exportLayout(text, kind, template);
  const { renderPdf } = await import('./document-pdf.mjs');
  return renderPdf(layout);
}
