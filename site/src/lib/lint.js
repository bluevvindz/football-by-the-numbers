// Copy rules: no em dashes in prose, no loaded words, never "decided"/"favored" about referees.
const BANNED = [/—/, /\bnormal\b/i, /\brigged\b/i, /\bdecided the game\b/i, /(?<!\.)\b[Ll]ock\b/, /\bguaranteed?\b/i, /\bbest bet\b/i, /\bpicks? of the week\b/i, /\bdelve\b/i, /\bunlock\b/i];
export function lintCopy(pages) {
  const out = [];
  for (const p of pages) {
    const txt = p.body.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/data-[a-z]+='[^']*'/g, '');
    for (const re of BANNED) { const m = txt.match(re); if (m) out.push(`${p.path}: "${m[0]}" near "${txt.slice(Math.max(0, m.index - 40), m.index + 40).replace(/\s+/g, ' ')}"`); }
    if (p.path === '/refs/' && /\b(favou?red|favors?|decided)\b/i.test(txt.replace('None shows a lasting lean', ''))) out.push('/refs/: referee wording uses favored/decided');
  }
  return out;
}
