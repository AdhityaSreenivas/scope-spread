// Step A: split the request into numbered sentences and words, keeping exact
// character offsets so every quote can be cut from the original text.

export interface Word {
  text: string;
  start: number; // offset in the full request
  end: number;
}

export interface Sentence {
  index: number; // 1-based, as shown in pointers (s2 = second sentence)
  text: string;
  start: number;
  end: number;
  words: Word[];
}

const hasSegmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl;

function splitSentences(text: string): Array<{ start: number; end: number }> {
  const out: Array<{ start: number; end: number }> = [];
  if (hasSegmenter) {
    const seg = new Intl.Segmenter('en', { granularity: 'sentence' });
    for (const s of seg.segment(text)) {
      out.push({ start: s.index, end: s.index + s.segment.length });
    }
  } else {
    const re = /[^.!?।\n]+[.!?।]*\s*/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) out.push({ start: m.index, end: m.index + m[0].length });
  }
  // Line breaks also end a sentence: chat messages often have no full stops.
  const refined: Array<{ start: number; end: number }> = [];
  for (const r of out) {
    let cursor = r.start;
    const chunk = text.slice(r.start, r.end);
    const re = /\n+|।\s*/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(chunk))) {
      const cut = r.start + m.index + m[0].length;
      refined.push({ start: cursor, end: cut });
      cursor = cut;
    }
    if (cursor < r.end) refined.push({ start: cursor, end: r.end });
  }
  return refined;
}

function splitWords(text: string, offset: number): Word[] {
  const words: Word[] = [];
  const re = /[\p{L}\p{N}₹$][\p{L}\p{M}\p{N}'’.,:/₹$%-]*[\p{L}\p{M}\p{N}%]|[\p{L}\p{N}₹$]\p{M}*/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    let w = m[0];
    // trailing punctuation belongs to the sentence, not the word
    while (/[.,:]$/.test(w)) w = w.slice(0, -1);
    words.push({ text: w, start: offset + m.index, end: offset + m.index + w.length });
  }
  return words;
}

export function segment(text: string): Sentence[] {
  const sentences: Sentence[] = [];
  for (const r of splitSentences(text)) {
    const raw = text.slice(r.start, r.end);
    const lead = raw.length - raw.trimStart().length;
    const trail = raw.length - raw.trimEnd().length;
    const start = r.start + lead;
    const end = r.end - trail;
    if (end <= start) continue;
    const words = splitWords(text.slice(start, end), start);
    if (words.length === 0) continue;
    sentences.push({ index: sentences.length + 1, text: text.slice(start, end), start, end, words });
  }
  return sentences;
}

export interface Pointer {
  sentence: number; // 1-based
  firstWord: number; // 1-based
  lastWord: number; // 1-based, inclusive
}

export interface ResolvedQuote {
  pointer: Pointer;
  text: string; // always a slice of the original request
  start: number;
  end: number;
}

/** Step C: cut a quote from the original text. Bad pointers are dropped, never repaired. */
export function resolvePointer(request: string, sentences: Sentence[], p: Pointer, maxWords = 25): ResolvedQuote | null {
  const s = sentences[p.sentence - 1];
  if (!s) return null;
  if (p.firstWord < 1 || p.lastWord < p.firstWord || p.lastWord > s.words.length) return null;
  if (p.lastWord - p.firstWord + 1 > maxWords) return null;
  const start = s.words[p.firstWord - 1].start;
  const end = s.words[p.lastWord - 1].end;
  return { pointer: p, text: request.slice(start, end), start, end };
}

/** Find the pointer for a character span (used by the rules to turn a match into a pointer). */
export function pointerForSpan(sentences: Sentence[], start: number, end: number): Pointer | null {
  for (const s of sentences) {
    if (start < s.start || start >= s.end) continue;
    let first = -1;
    let last = -1;
    s.words.forEach((w, i) => {
      if (w.end > start && w.start < end) {
        if (first === -1) first = i + 1;
        last = i + 1;
      }
    });
    if (first === -1) return null;
    return { sentence: s.index, firstWord: first, lastWord: last };
  }
  return null;
}

export function formatPointer(p: Pointer): string {
  return p.firstWord === p.lastWord ? `s${p.sentence} w${p.firstWord}` : `s${p.sentence} w${p.firstWord}-${p.lastWord}`;
}
