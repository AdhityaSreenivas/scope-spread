// The client answer link (improvement 1). No server: the questions travel inside the link itself,
// and the client's answers travel back inside a second link. Nothing is stored anywhere.

export interface AskQuestion {
  id: string; // dimension id
  text: string;
  options: Array<{ key: string; label: string }>; // empty = the client types an answer
}

export interface AskPayload {
  v: 1;
  type: string; // project type id
  from: string; // how the freelancer signs, may be empty
  questions: AskQuestion[];
}

export interface AnswerPayload {
  v: 1;
  type: string;
  answers: Record<string, { key?: string; text?: string }>;
}

function toB64Url(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64Url(s: string): string {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

const MAX_TEXT = 300;

export function encodeAsk(p: AskPayload): string {
  return toB64Url(JSON.stringify(p));
}

export function encodeAnswers(p: AnswerPayload): string {
  return toB64Url(JSON.stringify(p));
}

/** Read a question link. Anything malformed returns null; strings are cut to a safe length. */
export function decodeAsk(s: string): AskPayload | null {
  try {
    const p = JSON.parse(fromB64Url(s));
    if (p?.v !== 1 || !Array.isArray(p.questions) || typeof p.type !== 'string') return null;
    return {
      v: 1,
      type: String(p.type).slice(0, 20),
      from: typeof p.from === 'string' ? p.from.slice(0, 60) : '',
      questions: p.questions.slice(0, 12).map((q: AskQuestion) => ({
        id: String(q.id).slice(0, 30),
        text: String(q.text).slice(0, MAX_TEXT),
        options: Array.isArray(q.options) ? q.options.slice(0, 5).map((o) => ({ key: String(o.key).slice(0, 30), label: String(o.label).slice(0, 120) })) : [],
      })),
    };
  } catch {
    return null;
  }
}

export function decodeAnswers(s: string): AnswerPayload | null {
  try {
    const p = JSON.parse(fromB64Url(s));
    if (p?.v !== 1 || typeof p.answers !== 'object' || p.answers === null || typeof p.type !== 'string') return null;
    const answers: AnswerPayload['answers'] = {};
    for (const [k, a] of Object.entries(p.answers as Record<string, { key?: unknown; text?: unknown }>).slice(0, 12)) {
      answers[String(k).slice(0, 30)] = {
        key: typeof a?.key === 'string' ? a.key.slice(0, 30) : undefined,
        text: typeof a?.text === 'string' ? a.text.slice(0, MAX_TEXT) : undefined,
      };
    }
    return { v: 1, type: String(p.type).slice(0, 20), answers };
  } catch {
    return null;
  }
}
