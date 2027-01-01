// The review pipeline: segment -> read -> resolve -> gaps -> spread + rank.
// Everything here is plain, tested code. Labels come from the effort table,
// quotes are cut from the original request by pointer, and the brief is filled
// only from confirmed points.

import { Dimension, ProjectType, Reading } from './effortTables';
import { Pointer, ResolvedQuote, Sentence, formatPointer, pointerForSpan, resolvePointer, segment } from './segment';
import { VagueHit, findVague } from './vague';

export type Label = 'Confirmed' | 'Unclear' | 'Missing';
export type Source = 'request' | 'client-told-me' | 'client-answered' | 'effort-table';

export interface Point {
  dimId: string;
  dimLabel: string;
  label: Label;
  source: Source;
  quote: ResolvedQuote | null; // null for Missing and for "client told me"
  reading: Reading | null; // the reading the wording settles, if any
  vague: VagueHit[]; // vague words inside the quote
  note?: string; // the user's note for "client told me"
  issue?: string; // why a settling phrase still is not Confirmed (two values, a change of mind, not sure)
  hours: { min: number; max: number };
  dimension: Dimension;
}

export interface Override {
  label: Label;
  readingKey?: string;
  note?: string;
  via?: 'link'; // the client answered through the question link
}

export interface Review {
  request: string;
  type: ProjectType;
  sentences: Sentence[];
  project: ResolvedQuote | null; // the phrase that names the project
  points: Point[];
  vague: VagueHit[];
  spread: { min: number; max: number; base: number };
  driver: Point | null; // the open point that moves the spread most
  questions: Question[];
  needsCheck: string[]; // sentences no rule matched, for the user to read
}

export interface Question {
  number: number;
  dimId: string;
  text: string;
  options: Reading[]; // empty for open questions (budget, date)
  hoursRemoved: number;
  forced: boolean; // budget and launch date are always in the first five
}

/** Cut the clause around a match: the words between commas/semicolons, at most 12 words. */
function clauseQuote(request: string, sentences: Sentence[], start: number, end: number): ResolvedQuote | null {
  const p = pointerForSpan(sentences, start, end);
  if (!p) return null;
  const s = sentences[p.sentence - 1];
  let first = p.firstWord;
  let last = p.lastWord;
  const gapHasBreak = (a: number, b: number) => /[,;:()—–!?]|\s-\s/.test(request.slice(a, b));
  while (first > 1 && !gapHasBreak(s.words[first - 2].end, s.words[first - 1].start) && last - first < 11) first--;
  while (last < s.words.length && !gapHasBreak(s.words[last - 1].end, s.words[last].start) && last - first < 11) last++;
  const pointer: Pointer = { sentence: s.index, firstWord: first, lastWord: last };
  return resolvePointer(request, sentences, pointer);
}

function rangeOf(readings: Reading[]): { min: number; max: number } {
  return { min: Math.min(...readings.map((r) => r.min)), max: Math.max(...readings.map((r) => r.max)) };
}

function firstMatch(request: string, patterns: RegExp[]): { start: number; end: number } | null {
  let best: { start: number; end: number } | null = null;
  for (const p of patterns) {
    const m = new RegExp(p.source, p.flags.replace('g', '')).exec(request);
    if (m && (!best || m.index < best.start)) best = { start: m.index, end: m.index + m[0].length };
  }
  return best;
}

/** Words that say the client has not decided yet. A point with one of these is never Confirmed. */
export const UNSURE =
  /\b(don'?t know|do not know|not sure|unsure|maybe|perhaps|probably|will (check|confirm|let you know|decide)|let me (check|think|confirm)|tbd|to be decided|not decided|undecided|no idea|depends|either|pata nahi|dekhte hain|baad mein)\b|(?<![\p{L}\p{M}])(शायद|पता नहीं|बाद में)(?![\p{L}\p{M}])/iu;

/** "Not", "no" or "don't need" just before the words, as in "we don't need online payment". */
export function negated(text: string, at: number): boolean {
  const clause = text.slice(Math.max(0, at - 30), at).split(/[,;.!?।]/).pop() ?? '';
  if (/\b(no|not) (later|more) than\s*$/i.test(clause)) return false;
  return /\b(not|no|never|don'?t|doesn'?t|won'?t|without|nahi|nahin)\b[^,;]{0,16}$/i.test(clause) || /(नहीं|मत)\s*$/u.test(clause);
}

/** A later sentence that takes something back ("Actually, only cash on delivery"). */
const CHANGE_OF_MIND = /\b(actually|instead|rather|on second thought|change of plan|correction|no wait|scratch that)\b/i;

interface Hit {
  reading: string;
  start: number;
  end: number;
}

function settleHits(request: string, dim: Dimension): Hit[] {
  const hits: Hit[] = [];
  for (const s of dim.settle) {
    const re = new RegExp(s.pattern.source, s.pattern.flags.includes('g') ? s.pattern.flags : s.pattern.flags + 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(request))) {
      if (!m[0].length) { re.lastIndex++; continue; }
      if (negated(request, m.index)) continue;
      const h = { reading: s.reading, start: m.index, end: m.index + m[0].length };
      // A shorter hit inside a longer one ("online payment" inside "online payment and COD") is the same point.
      if (hits.some((x) => h.start >= x.start && h.end <= x.end)) continue;
      hits.push(h);
    }
  }
  return hits.sort((a, b) => a.start - b.start);
}

const norm = (t: string) => t.toLowerCase().replace(/[\s,.]+/g, '');
/** Every amount of money written in the text, for spotting two different budgets. */
const MONEY_ALL = /(₹|\brs\.?|\binr)\s?\d[\d,.]*\s?(k|lakh|lakhs)?|\b\d[\d,.]*\s?(k|lakh|lakhs|rupees|inr)\b|\d[\d,.]*\s?(रुपये|रुपए|हज़ार|हजार|लाख)/giu;

/** Why a settling phrase still cannot be Confirmed, or null if it can. */
function conflictFor(request: string, sentences: Sentence[], dim: Dimension, hits: Hit[]): string | null {
  if (dim.kind === 'money') {
    const amounts = [...request.matchAll(MONEY_ALL)].map((m) => m[0]);
    const distinct = [...new Map(amounts.map((a) => [norm(a).replace(/^(rs|inr|₹)/, ''), a.trim().replace(/[.,]+$/, '')])).values()];
    if (distinct.length > 1) return `two different amounts: ${distinct.slice(0, 3).map((v) => `"${v}"`).join(' and ')}`;
  } else if (dim.kind !== 'hours') {
    const vals = [...new Set(hits.map((h) => norm(request.slice(h.start, h.end))))];
    if (vals.length > 1) return `two different dates: ${[...new Map(hits.map((h) => [norm(request.slice(h.start, h.end)), request.slice(h.start, h.end)])).values()].slice(0, 3).map((v) => `"${v}"`).join(' and ')}`;
  } else if (new Set(hits.map((h) => h.reading)).size > 1) return 'the message says two different things';
  // A later sentence about the same decision that changes its mind.
  const first = hits[0];
  const firstSentence = sentences.find((s) => first.start >= s.start && first.start < s.end)?.index ?? 0;
  for (const s of sentences) {
    if (s.index <= firstSentence || !CHANGE_OF_MIND.test(s.text)) continue;
    if (dim.touch.some((re) => new RegExp(re.source, re.flags.replace('g', '')).test(s.text))) return `the client changes their mind: "${s.text}"`;
  }
  return null;
}

function classify(request: string, sentences: Sentence[], dim: Dimension): Omit<Point, 'dimension'> {
  const base = { dimId: dim.id, dimLabel: dim.label };
  // A settling phrase wins over a bare mention. Negated phrases never settle anything.
  const hits = settleHits(request, dim);
  if (hits.length) {
    const h = hits[0];
    const quote = clauseQuote(request, sentences, h.start, h.end);
    if (quote) {
      const reading = dim.readings.find((r) => r.key === h.reading) ?? null;
      const vague = findVague(request, quote.start, quote.end);
      const conflict = conflictFor(request, sentences, dim, hits);
      const unsure = UNSURE.test(quote.text);
      if (vague.length === 0 && reading && !conflict && !unsure) {
        return { ...base, label: 'Confirmed', source: 'request', quote, reading, vague, hours: { min: reading.min, max: reading.max } };
      }
      return { ...base, label: 'Unclear', source: 'request', quote, reading: null, vague, issue: conflict ?? (unsure ? 'the client is not sure yet' : undefined), hours: rangeOf(dim.readings) };
    }
  }
  const touched = firstMatch(request, dim.touch);
  if (touched) {
    const quote = clauseQuote(request, sentences, touched.start, touched.end);
    if (quote) {
      const vague = findVague(request, quote.start, quote.end);
      return { ...base, label: 'Unclear', source: 'request', quote, reading: null, vague, hours: rangeOf(dim.readings) };
    }
  }
  return { ...base, label: 'Missing', source: 'effort-table', quote: null, reading: null, vague: [], hours: rangeOf(dim.readings) };
}

export function review(request: string, type: ProjectType, overrides: Record<string, Override> = {}): Review {
  const sentences = segment(request);
  const points: Point[] = type.dimensions.map((dim) => {
    const auto = { ...classify(request, sentences, dim), dimension: dim };
    const o = overrides[dim.id];
    if (!o) return auto;
    if (o.label === 'Confirmed') {
      const reading = dim.readings.find((r) => r.key === o.readingKey) ?? auto.reading ?? null;
      if (!reading) return auto; // a confirmed point must name a reading
      const fromRequest = auto.label === 'Confirmed' && auto.reading?.key === reading.key && !o.note;
      return {
        ...auto,
        label: 'Confirmed',
        source: o.via === 'link' ? 'client-answered' : fromRequest ? 'request' : 'client-told-me',
        reading,
        note: o.note,
        hours: { min: reading.min, max: reading.max },
      };
    }
    return { ...auto, label: o.label, reading: null, note: o.note, hours: rangeOf(dim.readings) };
  });

  const projectMatch = new RegExp(type.detect.source, type.detect.flags.replace('g', '')).exec(request);
  const project = projectMatch ? clauseQuote(request, sentences, projectMatch.index, projectMatch.index + projectMatch[0].length) : null;

  const hourPoints = points.filter((p) => p.dimension.kind === 'hours');
  const spread = {
    base: type.baseHours,
    min: type.baseHours + hourPoints.reduce((a, p) => a + p.hours.min, 0),
    max: type.baseHours + hourPoints.reduce((a, p) => a + p.hours.max, 0),
  };
  const open = points.filter((p) => p.label !== 'Confirmed');
  const driver =
    open.filter((p) => p.dimension.kind === 'hours').sort((a, b) => b.hours.max - b.hours.min - (a.hours.max - a.hours.min))[0] ?? null;

  const questions = rankQuestions(open);

  // Sentences that no point quotes: shown as "Read these yourself".
  const quoted = points.filter((p) => p.quote).map((p) => p.quote!.pointer.sentence);
  if (project) quoted.push(project.pointer.sentence);
  const needsCheck = sentences
    .filter((s) => !quoted.includes(s.index) && s.words.length > 2)
    .map((s) => `s${s.index}: ${s.text}`);

  return { request, type, sentences, project, points, vague: findVague(request), spread, driver, questions, needsCheck };
}

/** Hours removed = highest reading minus lowest. Budget and launch date always sit in the first five. */
export function rankQuestions(open: Point[]): Question[] {
  const hourQs = open
    .filter((p) => p.dimension.kind === 'hours')
    .map((p) => ({ p, removed: p.hours.max - p.hours.min }))
    .sort((a, b) => b.removed - a.removed || a.p.dimension.label.localeCompare(b.p.dimension.label));
  const forced = open.filter((p) => p.dimension.kind !== 'hours');
  const ordered: Array<{ p: Point; removed: number; forced: boolean }> = hourQs.map((x) => ({ ...x, forced: false }));
  // Insert budget and date at positions 4 and 5 (or earlier if the list is short).
  forced.forEach((p, i) => {
    const at = Math.min(3 + i, ordered.length);
    ordered.splice(at, 0, { p, removed: 0, forced: true });
  });
  return ordered.map((x, i) => ({
    number: i + 1,
    dimId: x.p.dimId,
    text: questionText(x.p),
    options: x.p.dimension.kind === 'hours' ? x.p.dimension.readings : [],
    hoursRemoved: x.removed,
    forced: x.forced,
  }));
}

function questionText(p: Point): string {
  if (p.label === 'Unclear' && p.quote && p.dimension.kind === 'hours') {
    return `${p.dimension.question.replace(/\?$/, '')} (you wrote "${p.quote.text}")?`;
  }
  return p.dimension.question;
}

/**
 * A typed answer from the client link, for budget or launch date. It only counts when it names an amount or a date,
 * with no vague or unsure words and no second value. Otherwise it stays Unclear for the freelancer to read.
 */
export function judgeFreeAnswer(dim: Dimension, text: string): { ok: boolean; why: string } {
  if (UNSURE.test(text)) return { ok: false, why: 'the client is not sure yet' };
  const vague = findVague(text);
  if (vague.length) return { ok: false, why: `vague: "${vague[0].text}" (${vague[0].why})` };
  // The question already asks for the budget, so a bare amount ("Rs 25,000") is an answer.
  const hits =
    dim.kind === 'money'
      ? [...text.matchAll(new RegExp(MONEY_ALL.source, MONEY_ALL.flags))].filter((m) => !negated(text, m.index ?? 0)).map((m) => ({ reading: dim.readings[0].key, start: m.index ?? 0, end: (m.index ?? 0) + m[0].length }))
      : settleHits(text, dim);
  if (!hits.length) return { ok: false, why: dim.kind === 'money' ? 'no amount given' : dim.kind === 'time' ? 'no date given' : 'not settled' };
  if (dim.kind !== 'hours' && new Set(hits.map((h) => norm(text.slice(h.start, h.end)))).size > 1) return { ok: false, why: 'two different values' };
  return { ok: true, why: '' };
}

export function pointerLabel(q: ResolvedQuote | null): string {
  return q ? formatPointer(q.pointer) : 'effort table';
}

/** Improvement 3 (first part): the spread in rupees at the freelancer's own hourly rate. */
export function rupeeRange(spread: { min: number; max: number }, rate: number): { min: string; max: string } | null {
  if (!Number.isFinite(rate) || rate <= 0) return null;
  const fmt = (n: number) => `₹${Math.round(n * rate).toLocaleString('en-IN')}`;
  return { min: fmt(spread.min), max: fmt(spread.max) };
}

/** Hours at the user's own pace (improvement 3): 0.75 faster, 1 typical, 1.25 slower. */
export function atPace(hours: number, pace: number): number {
  return Math.round(hours * (Number.isFinite(pace) && pace > 0 ? pace : 1));
}

/**
 * "Try an answer": the spread if the client picked these readings.
 * A simulation only. It never changes labels, and the brief never reads it.
 */
export function whatIfSpread(r: Review, assumed: Record<string, string>): { min: number; max: number; count: number } {
  let min = r.spread.base;
  let max = r.spread.base;
  let count = 0;
  for (const p of r.points) {
    if (p.dimension.kind !== 'hours') continue;
    const key = p.label !== 'Confirmed' ? assumed[p.dimId] : undefined;
    const reading = key ? p.dimension.readings.find((x) => x.key === key) : undefined;
    if (reading) {
      count++;
      min += reading.min;
      max += reading.max;
    } else {
      min += p.hours.min;
      max += p.hours.max;
    }
  }
  return { min, max, count };
}

/** How far the spread narrows if the client answers the top n questions (their widest gaps). */
export function narrowedBy(r: Review, n: number): number {
  return r.questions.slice(0, n).reduce((a, q) => a + q.hoursRemoved, 0);
}

export interface Package {
  name: 'Basic' | 'Standard' | 'Complete';
  items: Array<{ label: string; choice: string; fixed: boolean }>;
  hours: { min: number; max: number };
}

/**
 * Three packages built from the effort table: the lightest, middle and fullest reading of every open decision.
 * Settled decisions are the same in all three. The client picks the scope instead of the freelancer guessing.
 */
export function packages(r: Review): Package[] {
  const names: Package['name'][] = ['Basic', 'Standard', 'Complete'];
  return names.map((name, tier) => {
    const items: Package['items'] = [];
    let min = r.spread.base;
    let max = r.spread.base;
    for (const p of r.points) {
      if (p.dimension.kind !== 'hours') continue;
      if (p.label === 'Confirmed' && p.reading) {
        items.push({ label: p.dimension.briefField, choice: p.reading.label, fixed: true });
        min += p.reading.min;
        max += p.reading.max;
        continue;
      }
      const sorted = [...p.dimension.readings].sort((a, b) => a.max - b.max || a.min - b.min);
      // Standard: the middle answer; with two answers, the fuller one when it is a small job (12 h or less).
      const middle = sorted.length >= 3 ? sorted[Math.floor(sorted.length / 2)] : sorted[sorted.length - 1].max <= 12 ? sorted[sorted.length - 1] : sorted[0];
      const pick = tier === 0 ? sorted[0] : tier === 2 ? sorted[sorted.length - 1] : middle;
      items.push({ label: p.dimension.briefField, choice: pick.label, fixed: false });
      min += pick.min;
      max += pick.max;
    }
    return { name, items, hours: { min, max } };
  });
}
