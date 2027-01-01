// A reviewed list of words that sound like requirements but cannot be checked.

export interface VagueTerm {
  pattern: RegExp;
  why: string;
}

export const VAGUE_TERMS: VagueTerm[] = [
  // Hinglish words clients often write (improvement 2, first part)
  { pattern: /\bjaldi( se)?\b|\bturant\b/i, why: 'Hinglish for "soon": no date' },
  { pattern: /\b(simple|achha|accha|badhiya|sundar) sa\b/i, why: 'Hinglish taste word, no reference' },
  { pattern: /\b(thoda|kuch|bahut)\b/i, why: 'Hinglish for "some": no number' },
  { pattern: /\b(sasta|kam budget|budget kam)\b/i, why: 'Hinglish for "cheap": no number' },
  { pattern: /\b(jldi|jaldii|jaldi jaldi)\b/i, why: 'Hinglish for "soon": no date' },
  { pattern: /\b(acha|achchha) sa\b|\bsimple type\b|\bbadiya\b/i, why: 'Hinglish taste word, no reference' },
  { pattern: /\bsaste?\b/i, why: 'Hinglish for "cheap": no number' },
  // Devanagari (no \b: it does not work for Hindi letters)
  { pattern: /(?<![\p{L}\p{M}])(जल्दी|तुरंत)(?![\p{L}\p{M}])/u, why: 'Hindi for "soon": no date' },
  { pattern: /(?<![\p{L}\p{M}])(सस्ता|सस्ते|कम बजट)(?![\p{L}\p{M}])/u, why: 'Hindi for "cheap": no number' },
  { pattern: /(?<![\p{L}\p{M}])(थोड़ा|कुछ|बहुत)(?![\p{L}\p{M}])/u, why: 'Hindi for "some": no number' },
  { pattern: /(?<![\p{L}\p{M}])(बढ़िया|सुंदर|अच्छा सा|सिंपल|मॉडर्न)(?![\p{L}\p{M}])/u, why: 'Hindi taste word, no reference' },
  { pattern: /\bnothing too fancy\b/i, why: 'no measurable meaning' },
  { pattern: /\bfancy\b/i, why: 'no measurable meaning' },
  { pattern: /\bsimple\b/i, why: 'simple for whom? no scope given' },
  { pattern: /\bmodern\b/i, why: 'no reference for the look' },
  { pattern: /\bclean\b/i, why: 'no reference for the look' },
  { pattern: /\bproper\b/i, why: 'no measurable meaning' },
  { pattern: /\bprofessional\b/i, why: 'no reference for the look' },
  { pattern: /\b(nice|attractive|beautiful|stylish|premium|elegant|sleek)\b/i, why: 'taste word, no reference' },
  { pattern: /\buser[- ]friendly\b|\beasy to use\b/i, why: 'no test for it' },
  { pattern: /\basap\b|\bas soon as possible\b/i, why: 'no date' },
  { pattern: /\b(quickly|quick|urgent|urgently|soon)\b/i, why: 'no date' },
  { pattern: /\bnext (week|month)\b/i, why: 'no fixed date' },
  { pattern: /\bflexible\b/i, why: 'no number' },
  { pattern: /\bnot too much\b/i, why: 'no number' },
  { pattern: /\b(reasonable|affordable|cheap|low[- ]cost)\b/i, why: 'no number' },
  { pattern: /\bsomething for\b|\bsome kind of\b|\bsomething like\b/i, why: 'the feature is not named' },
  { pattern: /\betc\.?\b|\band so on\b/i, why: 'the list is open' },
  { pattern: /\blike\s+(amazon|myntra|flipkart|zomato|swiggy|apple|nike|uber|instagram)\b/i, why: 'which part of it?' },
  { pattern: /\b(basic|standard|minimal)\b/i, why: 'no scope given' },
  { pattern: /\b(around|approx(imately)?|about|roughly)\s+(rs\.?\s?|₹\s?)?\d[\d,.]*/i, why: 'approximate number' },
  { pattern: /\b(few|some|many|a lot of|lots of)\b/i, why: 'no number' },
  { pattern: /\b(seamless|smooth|fast|best|good)\b/i, why: 'no test for it' },
];

export interface VagueHit {
  start: number;
  end: number;
  text: string;
  why: string;
}

export function findVague(request: string, from = 0, to = request.length): VagueHit[] {
  const hits: VagueHit[] = [];
  const slice = request.slice(from, to);
  for (const t of VAGUE_TERMS) {
    const re = new RegExp(t.pattern.source, t.pattern.flags.includes('g') ? t.pattern.flags : t.pattern.flags + 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(slice))) {
      const start = from + m.index;
      const end = start + m[0].length;
      // skip hits nested inside an earlier, longer hit ("fancy" inside "nothing too fancy")
      if (hits.some((h) => start >= h.start && end <= h.end)) continue;
      hits.push({ start, end, text: request.slice(start, end), why: t.why });
    }
  }
  return hits.sort((a, b) => a.start - b.start);
}
