import { splitResume } from './resume-editor.mjs';

const bullet = /^[-–—*•●▪◦‣]\s+\S/u;
const contact = /@|https?:\/\/|(?:linkedin|github)\.com\/|\+?\d[\d ().-]{6,}\d/i;
const dateRange = /\b(?:19|20)\d{2}\s*[-–—]\s*(?:\w+\s+)?(?:\d{4}|present|current)\b/i;
const extraSection = /^(?:profile|objective|professional profile|summary of qualifications|core competencies|areas of expertise|technical expertise|professional skills|technologies|work history|relevant experience|employment|awards|volunteer experience|publications|training|licenses and certifications):?$/i;

// The editable text is authoritative. Style existing lines without synthesizing
// names, headings, bullet markers or other text that the applicant didn't review.
export function documentLayout(text, kind = 'resume') {
  const source = text.trim().replace(/\r\n?/g, '\n');
  const letter = kind === 'letter';
  const blocks = letter ? [{lines:source.split('\n')}] : splitResume(source);
  const rows = [];
  let gap = false;
  for (const block of blocks) {
    for (const [index, line] of block.lines.entries()) {
      const value = line.trim();
      if (!value) { gap = true; continue; }
      let type = 'body';
      if (bullet.test(value)) type = 'bullet';
      else if (letter) {
        if (/^dear\s/i.test(value) && value.length <= 100) type = 'salutation';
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

// Called only after the public export function's format and size checks.
export async function renderApplicationDocx(text, kind) {
  const { BorderStyle, Document, HeadingLevel, Packer, Paragraph, TextRun } = await import('docx');
  const letter = kind === 'letter';
  const rows = documentLayout(text, kind);
  const margin = letter ? 1440 : 1008; // twips, 1 inch and 0.7 inch respectively
  const styles = {
    name:{ size:42, bold:true, color:'102D46' },
    contact:{ size:20, color:'465C70' },
    heading:{ size:24, bold:true, color:'12544E' },
    subheading:{ size:22, bold:true, color:'102D46' },
    salutation:{ bold:true },
  };
  const children = rows.map(({ type, text, gap }, index) => {
    const heading = type === 'heading';
    const next = rows[index + 1];
    const keepNext = next && ['name','heading','subheading','salutation','signoff'].includes(type);
    return new Paragraph({
      heading:heading ? HeadingLevel.HEADING_1 : type === 'subheading' ? HeadingLevel.HEADING_2 : undefined,
      keepNext, keepLines:text.length <= 180, widowControl:true,
      border:heading ? { bottom:{ style:BorderStyle.SINGLE, color:'B4CECA', size:5, space:2 } } : undefined,
      // Keep literal markers in w:t so plain-text parsers retain each list item.
      indent:type === 'bullet' ? { left:260, hanging:260 } : undefined,
      spacing:{
        before:!index ? 0 : heading ? 200 : gap ? (letter ? 200 : 110) : type === 'subheading' ? 80 : 0,
        after:heading ? 110 : type === 'name' ? 80 : 40,
        line:letter ? 324 : 288,
      },
      children:[new TextRun({ text, ...styles[type] })],
    });
  });
  const run = { font:'Arial', color:'203348', size:letter ? 23 : 22 };
  return Packer.toBlob(new Document({
    creator:'CareerKit',
    styles:{ default:{ document:{run}, heading1:{run}, heading2:{run} } },
    sections:[{
      properties:{ page:{
        size:{ width:12240, height:15840 },
        margin:{ top:margin, bottom:margin, left:margin, right:margin },
      } },
      children,
    }],
  }));
}
