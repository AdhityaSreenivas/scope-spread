import { useEffect, useMemo, useRef, useState } from 'react';
import { PROJECT_TYPES, detectType, getType } from '../engine/effortTables';
import { Label, Override, Point, review, rupeeRange } from '../engine/review';
import { briefMarkdown, buildBrief, checklist, questionsText } from '../engine/brief';
import { formatPointer } from '../engine/segment';
import { SAMPLES } from '../samples';

type Tab = 'review' | 'brief' | 'questions' | 'how';
const STORE_KEY = 'scope-spread:draft:v1';
const MAX_CHARS = 8000;

interface Draft {
  request: string;
  typeId: string | null;
  overrides: Record<string, Override>;
  briefEdits: Record<string, string>;
}

function loadDraft(): Draft {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return { briefEdits: {}, ...JSON.parse(raw) } as Draft;
  } catch {
    /* ignore */
  }
  return { request: '', typeId: null, overrides: {}, briefEdits: {} };
}

function copy(text: string, done: (msg: string) => void) {
  navigator.clipboard?.writeText(text).then(
    () => done('Copied'),
    () => done('Copy failed: select and copy by hand'),
  );
}

export default function App() {
  const initial = useMemo(loadDraft, []);
  const [input, setInput] = useState(initial.request);
  const [request, setRequest] = useState(initial.request);
  const [typeId, setTypeId] = useState<string | null>(initial.typeId);
  const [overrides, setOverrides] = useState<Record<string, Override>>(initial.overrides);
  const [briefEdits, setBriefEdits] = useState<Record<string, string>>(initial.briefEdits);
  const [tab, setTab] = useState<Tab>('review');
  const [focus, setFocus] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const toastTimer = useRef<number | undefined>(undefined);

  const type = useMemo(() => (typeId ? getType(typeId) : detectType(request)), [typeId, request]);
  const r = useMemo(() => (request.trim() ? review(request, type, overrides) : null), [request, type, overrides]);

  useEffect(() => {
    const d: Draft = { request, typeId, overrides, briefEdits };
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(d));
    } catch {
      /* storage full or blocked: the app still works */
    }
  }, [request, typeId, overrides, briefEdits]);

  function say(msg: string) {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2200);
  }

  function runReview(text = input) {
    const t = text.slice(0, MAX_CHARS);
    setRequest(t);
    setOverrides({});
    setBriefEdits({});
    setTypeId(null);
    setFocus(null);
    setTab('review');
  }

  function setOverride(dimId: string, o: Override | null) {
    setOverrides((prev) => {
      const next = { ...prev };
      if (o) next[dimId] = o;
      else delete next[dimId];
      return next;
    });
  }

  function clearAll() {
    setInput('');
    setRequest('');
    setOverrides({});
    setBriefEdits({});
    setTypeId(null);
    localStorage.removeItem(STORE_KEY);
    say('Cleared from this browser');
  }

  const counts = r
    ? (['Confirmed', 'Unclear', 'Missing'] as Label[]).map((l) => [l, r.points.filter((p) => p.label === l).length] as const)
    : [];

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>Scope Spread</h1>
          <p className="tag">See how wide a client request really is before you quote.</p>
        </div>
        <nav className="tabs" aria-label="Views">
          {(
            [
              ['review', 'Review'],
              ['brief', 'Brief and checklist'],
              ['questions', `Questions${r ? ` (${r.questions.length})` : ''}`],
              ['how', 'How it works'],
            ] as Array<[Tab, string]>
          ).map(([k, l]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)} aria-current={tab === k}>
              {l}
            </button>
          ))}
        </nav>
      </header>

      <main className="grid">
        <section className="left" aria-label="Client request">
          <label htmlFor="req" className="h2">
            1. Paste one client request
          </label>
          <textarea
            id="req"
            value={input}
            maxLength={MAX_CHARS}
            placeholder="Paste the message from chat, email or your call notes…"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') runReview();
            }}
          />
          <div className="row">
            <button className="primary" onClick={() => runReview()} disabled={!input.trim()}>
              Review request
            </button>
            <span className="muted">{input.length}/{MAX_CHARS}</span>
            <button className="link" onClick={clearAll}>
              Clear
            </button>
          </div>
          <p className="muted small">Try a sample:</p>
          <div className="samples">
            {SAMPLES.map((s) => (
              <button
                key={s.title}
                onClick={() => {
                  setInput(s.text);
                  runReview(s.text);
                }}
              >
                {s.title}
              </button>
            ))}
          </div>
          <p className="muted small privacy">
            Nothing leaves this browser. Reviews run on this page, and your draft is saved only in this browser until you
            press Clear. Remove phone numbers and emails before pasting if you share this screen.
          </p>

          {r && (
            <>
              <div className="typebox">
                <label htmlFor="ptype">Project type</label>
                <select id="ptype" value={type.id} onChange={(e) => { setTypeId(e.target.value); setOverrides({}); }}>
                  {PROJECT_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <span className="muted small">{typeId ? 'chosen by you' : 'detected, change if wrong'}</span>
              </div>
              <h2 className="h2">Request, exactly as pasted</h2>
              <Highlighted request={request} points={r.points} vague={r.vague} focus={focus} />
              <p className="legend small">
                <span className="mark c">Confirmed</span> <span className="mark u">Unclear</span>{' '}
                <span className="vg">vague word</span>
              </p>
              {r.needsCheck.length > 0 && (
                <details className="check">
                  <summary>Read these yourself ({r.needsCheck.length})</summary>
                  <p className="small muted">No rule quoted these sentences. They may hold details worth a question.</p>
                  <ul>
                    {r.needsCheck.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          )}
        </section>

        <section className="right" aria-live="polite">
          {!r && tab !== 'how' && (
            <div className="empty">
              <h2>2. Review it here</h2>
              <p>
                Every point gets a label (Confirmed, Unclear or Missing), the exact phrase it came from, and, for every gap,
                the possible readings with an hour range.
              </p>
              <p className="muted">Paste a request on the left, or tap a sample.</p>
            </div>
          )}
          {r && tab === 'review' && (
            <ReviewView r={r} counts={counts} focus={focus} setFocus={setFocus} setOverride={setOverride} overrides={overrides} />
          )}
          {r && tab === 'brief' && <BriefView r={r} edits={briefEdits} setEdits={setBriefEdits} say={say} />}
          {r && tab === 'questions' && <QuestionsView r={r} say={say} />}
          {tab === 'how' && <HowView />}
        </section>
      </main>
      <footer>
        Hour ranges are our starting estimates for a solo freelancer, not a quote. Built by team OnePeace for CodeAtScale 2026, final round.
      </footer>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}

function Highlighted({ request, points, vague, focus }: { request: string; points: Point[]; vague: ReturnType<typeof review>['vague']; focus: string | null }) {
  // Build non-overlapping spans: quotes first (by start), vague words inside are underlined.
  const spans = points
    .filter((p) => p.quote && p.source !== 'client-told-me')
    .map((p) => ({ start: p.quote!.start, end: p.quote!.end, cls: p.label === 'Confirmed' ? 'c' : 'u', id: p.dimId }))
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const flat: typeof spans = [];
  for (const s of spans) {
    const last = flat[flat.length - 1];
    if (last && s.start < last.end) continue;
    flat.push(s);
  }
  const out: React.ReactNode[] = [];
  let i = 0;
  const renderText = (from: number, to: number, key: string) => {
    const parts: React.ReactNode[] = [];
    let j = from;
    for (const v of vague.filter((x) => x.start >= from && x.end <= to)) {
      if (v.start > j) parts.push(request.slice(j, v.start));
      parts.push(
        <span key={`${key}v${v.start}`} className="vg" title={`Vague: ${v.why}`}>
          {request.slice(v.start, v.end)}
        </span>,
      );
      j = v.end;
    }
    if (j < to) parts.push(request.slice(j, to));
    return parts;
  };
  flat.forEach((s, k) => {
    if (s.start > i) out.push(<span key={`t${k}`}>{renderText(i, s.start, `t${k}`)}</span>);
    out.push(
      <mark key={`m${k}`} className={`mark ${s.cls} ${focus === s.id ? 'focus' : ''}`} data-dim={s.id}>
        {renderText(s.start, s.end, `m${k}`)}
      </mark>,
    );
    i = s.end;
  });
  if (i < request.length) out.push(<span key="end">{renderText(i, request.length, 'end')}</span>);
  return <div className="request">{out}</div>;
}

function ReviewView({
  r,
  counts,
  focus,
  setFocus,
  setOverride,
  overrides,
}: {
  r: ReturnType<typeof review>;
  counts: ReadonlyArray<readonly [Label, number]>;
  focus: string | null;
  setFocus: (id: string | null) => void;
  setOverride: (id: string, o: Override | null) => void;
  overrides: Record<string, Override>;
}) {
  const scale = Math.max(200, Math.ceil(r.spread.max / 50) * 50);
  const hourRows = r.points.filter((p) => p.dimension.kind === 'hours');
  return (
    <div>
      <div className="spread">
        <div className="spread-head">
          <span className="muted small">Scope spread (estimate, not a quote)</span>
          <strong className="big">
            {r.spread.min} to {r.spread.max} hours
          </strong>
        </div>
        <div className="bar" aria-hidden>
          <div className="fill" style={{ left: `${(r.spread.min / scale) * 100}%`, width: `${((r.spread.max - r.spread.min) / scale) * 100}%` }} />
        </div>
        <div className="scale small muted">
          <span>0 h</span>
          <span>{scale} h</span>
        </div>
        <RateLine min={r.spread.min} max={r.spread.max} />
        {r.driver ? (
          <p className="small">
            Biggest driver: <strong>{r.driver.dimension.label}</strong> ({r.driver.hours.max - r.driver.hours.min} h apart).
            Answering question {r.questions.find((q) => q.dimId === r.driver!.dimId)?.number} removes up to that much.
          </p>
        ) : (
          <p className="small">Every decision that changes the hours is settled.</p>
        )}
        <details>
          <summary className="small">How the {r.spread.min} to {r.spread.max} hours add up</summary>
          <table className="tbl small">
            <thead>
              <tr>
                <th>Row</th>
                <th>Status</th>
                <th className="num">Low</th>
                <th className="num">High</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Setup every {r.type.label.toLowerCase()} needs</td>
                <td>fixed</td>
                <td className="num">{r.spread.base}</td>
                <td className="num">{r.spread.base}</td>
              </tr>
              {hourRows.map((p) => (
                <tr key={p.dimId}>
                  <td>{p.dimension.label}</td>
                  <td>{p.label}</td>
                  <td className="num">{p.hours.min}</td>
                  <td className="num">{p.hours.max}</td>
                </tr>
              ))}
              <tr className="total">
                <td>Total</td>
                <td />
                <td className="num">{r.spread.min}</td>
                <td className="num">{r.spread.max}</td>
              </tr>
            </tbody>
          </table>
        </details>
      </div>

      <div className="counts">
        {counts.map(([l, n]) => (
          <span key={l} className={`pill ${l[0].toLowerCase()}`}>
            {l} {n}
          </span>
        ))}
      </div>

      {(['Confirmed', 'Unclear', 'Missing'] as Label[]).map((label) => {
        const list = r.points.filter((p) => p.label === label);
        if (!list.length) return null;
        return (
          <div key={label} className="group">
            <h3 className={`gh ${label[0].toLowerCase()}`}>{label}</h3>
            {list.map((p) => (
              <PointCard
                key={p.dimId}
                p={p}
                open={focus === p.dimId}
                onToggle={() => setFocus(focus === p.dimId ? null : p.dimId)}
                override={overrides[p.dimId]}
                setOverride={(o) => setOverride(p.dimId, o)}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}

function PointCard({
  p,
  open,
  onToggle,
  override,
  setOverride,
}: {
  p: Point;
  open: boolean;
  onToggle: () => void;
  override?: Override;
  setOverride: (o: Override | null) => void;
}) {
  const [note, setNote] = useState(override?.note ?? '');
  const [reading, setReading] = useState(override?.readingKey ?? p.reading?.key ?? p.dimension.readings[0].key);
  const spreadable = p.dimension.kind === 'hours';
  return (
    <div className={`card ${open ? 'open' : ''}`}>
      <button className="card-head" onClick={onToggle} aria-expanded={open}>
        <span className="title">{p.dimension.label}</span>
        <span className="meta">
          {p.source === 'client-told-me' ? 'client told me' : p.quote ? formatPointer(p.quote.pointer) : 'effort table'}
          {spreadable && p.label !== 'Confirmed' && ` · ${p.hours.min} to ${p.hours.max} h`}
        </span>
      </button>
      {p.quote && p.source !== 'client-told-me' && <q className="quote">{p.quote.text}</q>}
      {p.label === 'Confirmed' && p.reading && (
        <p className="small">
          Reading: {p.dimension.kind === 'hours' ? `${p.reading.label} (${p.reading.min} to ${p.reading.max} h)` : p.reading.label}
          {p.note && <> · Note: {p.note}</>}
        </p>
      )}
      {p.vague.length > 0 && (
        <p className="small warn">
          Vague: {p.vague.map((v) => `"${v.text}" (${v.why})`).join(', ')}
        </p>
      )}
      {p.label === 'Missing' && <p className="small muted">The request does not touch this. It changes the effort, so it needs an answer.</p>}
      {open && (
        <div className="detail">
          {spreadable && p.label !== 'Confirmed' && (
            <>
              <p className="small muted">Possible readings. These are possibilities and never enter the brief.</p>
              <ul className="readings">
                {p.dimension.readings.map((rd, i) => (
                  <li key={rd.key}>
                    <span>
                      {'ABCDEFG'[i]}) {rd.label}
                    </span>
                    <span className="num">
                      {rd.min} to {rd.max} h
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="resolve">
            <p className="small"><strong>Resolve</strong></p>
            <label className="small">
              Client told me:
              <select value={reading} onChange={(e) => setReading(e.target.value)}>
                {p.dimension.readings.map((rd) => (
                  <option key={rd.key} value={rd.key}>
                    {rd.label}
                  </option>
                ))}
              </select>
            </label>
            <input
              className="note"
              placeholder={p.dimension.kind === 'hours' ? 'Note, for example "said on the call"' : 'What they said, for example "₹20,000" or "10 Feb"'}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <div className="row">
              <button
                className="primary small-btn"
                disabled={!note.trim()}
                title={note.trim() ? '' : 'A note is needed so the brief shows where this came from'}
                onClick={() => setOverride({ label: 'Confirmed', readingKey: reading, note: note.trim() })}
              >
                Mark confirmed
              </button>
              {p.label !== 'Unclear' && (
                <button className="small-btn" onClick={() => setOverride({ label: 'Unclear' })}>
                  Mark unclear
                </button>
              )}
              {override && (
                <button className="link" onClick={() => setOverride(null)}>
                  Undo my change
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function BriefView({
  r,
  edits,
  setEdits,
  say,
}: {
  r: ReturnType<typeof review>;
  edits: Record<string, string>;
  setEdits: (e: Record<string, string>) => void;
  say: (m: string) => void;
}) {
  const rows = buildBrief(r);
  const md = () => {
    let text = briefMarkdown(r);
    for (const [field, v] of Object.entries(edits)) text = text.replace(new RegExp(`\\| ${field.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\| [^|]*\\|`), `| ${field} | ${v} (edited by you) |`);
    return text;
  };
  return (
    <div>
      <div className="row between">
        <h2 className="h2">Draft brief</h2>
        <button className="primary" onClick={() => copy(md(), say)}>
          Copy brief as Markdown
        </button>
      </div>
      <p className="small muted">Filled only from confirmed points. Everything else reads "To be confirmed". You can edit any value.</p>
      <table className="tbl brief">
        <thead>
          <tr>
            <th>Field</th>
            <th>Value</th>
            <th>Source</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.field} className={row.confirmed ? '' : 'tbc'}>
              <td>{row.field}</td>
              <td>
                <input
                  aria-label={`${row.field} value`}
                  value={edits[row.field] ?? row.value}
                  onChange={(e) => setEdits({ ...edits, [row.field]: e.target.value })}
                />
                {edits[row.field] !== undefined && <span className="small muted"> edited by you</span>}
              </td>
              <td className="small">{row.source}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2 className="h2">Deliverables checklist</h2>
      <ul className="checklist">
        {checklist(r).map((c) => (
          <li key={c.item}>
            <input type="checkbox" aria-label={c.item} /> {c.item} <span className="small muted">({c.status})</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function QuestionsView({ r, say }: { r: ReturnType<typeof review>; say: (m: string) => void }) {
  const text = questionsText(r);
  return (
    <div>
      <div className="row between">
        <h2 className="h2">Questions to send</h2>
        <button className="primary" onClick={() => copy(text, say)} disabled={!r.questions.length}>
          Copy questions
        </button>
      </div>
      {r.questions.length === 0 ? (
        <p>Nothing is open. The brief is ready to price.</p>
      ) : (
        <>
          <p className="small muted">
            Ordered by the hours each answer removes. Budget and launch date always sit in the first five, because they decide
            which readings are possible. The client can reply with letters.
          </p>
          <ol className="qs">
            {r.questions.slice(0, 7).map((q) => (
              <li key={q.dimId}>
                <span>{q.text}</span>
                <span className="small muted"> {q.forced ? '(always asked early)' : `(removes up to ${q.hoursRemoved} h)`}</span>
                {q.options.length > 0 && (
                  <ol type="A">
                    {q.options.map((o) => (
                      <li key={o.key}>{o.label}</li>
                    ))}
                  </ol>
                )}
              </li>
            ))}
          </ol>
          <pre className="plain">{text}</pre>
        </>
      )}
    </div>
  );
}

function HowView() {
  return (
    <div className="how">
      <h2 className="h2">How Scope Spread works</h2>
      <ol>
        <li>
          <strong>Segment.</strong> The request is split into numbered sentences and words, and every word keeps its exact
          character position.
        </li>
        <li>
          <strong>Read.</strong> Rules from the effort table find the phrases that settle or touch each decision. A rule returns a
          pointer (sentence, first word, last word), never its own wording.
        </li>
        <li>
          <strong>Resolve.</strong> Code cuts each quote from the original text by its pointer, so a quote can never be reworded.
          A bad pointer is dropped, not repaired.
        </li>
        <li>
          <strong>Gaps.</strong> Every effort table row the request does not touch is Missing. The same request always gives the
          same list.
        </li>
        <li>
          <strong>Spread and rank.</strong> Each open decision adds its lowest and highest reading to the total. Questions are
          ordered by the hours each answer removes.
        </li>
        <li>
          <strong>Brief.</strong> A template reads only Confirmed points. Readings and the spread never reach it.
        </li>
      </ol>
      <p className="small muted">
        Hour ranges are the team's own starting estimates for one freelancer, not measured data. Vague words come from a reviewed
        list. Source code and tests are in the project repository.
      </p>
    </div>
  );
}

const RATE_KEY = 'scope-spread:rate:v1';

/** The spread in rupees at the user's own hourly rate. The rate stays in this browser. */
function RateLine({ min, max }: { min: number; max: number }) {
  const [rate, setRate] = useState<string>(() => {
    try {
      return localStorage.getItem(RATE_KEY) ?? '';
    } catch {
      return '';
    }
  });
  useEffect(() => {
    try {
      if (rate) localStorage.setItem(RATE_KEY, rate);
      else localStorage.removeItem(RATE_KEY);
    } catch {
      /* storage blocked: keep the rate for this visit only */
    }
  }, [rate]);
  const range = rupeeRange({ min, max }, Number(rate));
  return (
    <div className="rate small">
      <label>
        Your hourly rate (₹){' '}
        <input
          type="number"
          min={1}
          step={50}
          inputMode="numeric"
          value={rate}
          placeholder="e.g. 500"
          onChange={(e) => setRate(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
          aria-label="Your hourly rate in rupees"
        />
      </label>
      {range ? (
        <span>
          {' '}
          = <strong>{range.min} to {range.max}</strong> at your rate
        </span>
      ) : (
        <span className="muted"> Add your rate to see the spread in rupees.</span>
      )}
    </div>
  );
}
