// Quality hints run only on the readable text. Don't log it, echo private
// fragments, rely on the filename or prevent a user from keeping a short CV.
const letterOpening = /(?:^|\n)\s*(?:dear\s+(?:hiring|recruiting|recruitment|selection|sir|madam|team|[\p{L} .’'-]{1,65}\s*[,：:])|to whom it may concern\b|(?:cover letter|lettre de motivation)\s*(?:$|\n|[:—-])|madame,\s*monsieur)/iu;
const applicationIntro = /\bi(?:\s+am|['’]m)\s+(?:writing\s+to\s+(?:apply|express my interest)|applying for)\b/i;

/** @param {string} text */
export function resumeWarning(text) {
  if (!text?.trim()) return '';
  const opening = text.slice(0,2000).replace(/\r\n?/g,'\n');
  if (letterOpening.test(opening) || applicationIntro.test(opening)) {
    return 'This looks like a cover letter. Check that you selected your resume before using it for matches or applications.';
  }
  if (text.trim().length < 80 || text.split(/\r\n?|\n/).filter(line=>line.trim()).length < 3) {
    return 'This resume looks incomplete. Check that your skills and experience are included, or paste the full resume for a more reliable match.';
  }
  return '';
}
