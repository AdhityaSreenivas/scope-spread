import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PROJECT_TYPES, detectType, getType } from '../engine/effortTables';
import { Label, Override, Point, Review, atPace, judgeFreeAnswer, narrowedBy, packages, review, whatIfSpread } from '../engine/review';
import { Approval, HourEdits, approvalSnapshot, breakdown, changedSinceApproval, changesSinceRequest, deliverables, editedCount, projectMarkdown, withHourEdits } from '../engine/project';
import { briefMarkdown, buildBrief, questionsText } from '../engine/brief';
import { AnswerPayload, AskPayload, decodeAnswers, decodeAsk, encodeAnswers, encodeAsk } from '../engine/link';
import { SAMPLES } from '../samples';
import { Aurora, CountUp, HourStack, SplitChars, useGlobalFx, useScrollProgress } from './fx';

type Step = 'read' | 'ask' | 'packages' | 'brief';
const STORE_KEY = 'scope-spread:draft:v2';
const PREFS_KEY = 'scope-spread:prefs:v1';
const MAX_CHARS = 8000;

// Plain words for the three labels. The engine keeps its own names; people see these.
const WORDS: Record<Label, { name: string; long: string; cls: string }> = {
  Confirmed: { name: 'Clear', long: 'Clear: you can build on these', cls: 'c' },
  Unclear: { name: 'Vague', long: 'Vague: mentioned, but it could mean different things', cls: 'u' },
  Missing: { name: 'Not mentioned', long: 'Not mentioned: but it changes the price', cls: 'm' },
};

interface Draft {
  request: string;
  typeId: string | null;
  overrides: Record<string, Override>;
  briefEdits: Record<string, string>;
  assumed: Record<string, string>;
  approval?: Approval | null;
}
interface Prefs {
  rate: string;
  pace: number;
  from: string;
  hours?: Record<string, HourEdits>; // the freelancer's own hour estimates, per project type
}

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return { ...fallback, ...JSON.parse(raw) };
  } catch {
    /* storage blocked: start fresh */
  }
  return fallback;
}
function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: the app still works */
  }
}
const EMPTY: Draft = { request: '', typeId: null, overrides: {}, briefEdits: {}, assumed: {}, approval: null };

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const wa = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

function readHash(): { ask?: AskPayload; answers?: AnswerPayload } {
  const h = window.location.hash;
  if (h.startsWith('#ask=')) return { ask: decodeAsk(h.slice(5)) ?? undefined };
  if (h.startsWith('#answers=')) return { answers: decodeAnswers(h.slice(9)) ?? undefined };
  return {};
}

export default function App() {
  useGlobalFx();
  const [hash, setHash] = useState(readHash);
  useEffect(() => {
    const on = () => setHash(readHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  if (window.location.hash.startsWith('#ask=')) return <ClientPage payload={hash.ask ?? null} />;
  return (
    <Freelancer
      incoming={hash.answers ?? null}
      clearIncoming={() => {
        history.replaceState(null, '', window.location.pathname);
        setHash({});
      }}
    />
  );
}

/* ------------------------------------------------------------------ */
/* The freelancer's workspace                                          */
/* ------------------------------------------------------------------ */

function Freelancer({ incoming, clearIncoming }: { incoming: AnswerPayload | null; clearIncoming: () => void }) {
  const initial = useMemo(() => load<Draft>(STORE_KEY, EMPTY), []);
  const [prefs, setPrefs] = useState<Prefs>(() => load<Prefs>(PREFS_KEY, { rate: '', pace: 1, from: '' }));
  const [input, setInput] = useState(initial.request);
  const [request, setRequest] = useState(initial.request);
  const [typeId, setTypeId] = useState<string | null>(initial.typeId);
  const [overrides, setOverrides] = useState<Record<string, Override>>(initial.overrides);
  const [briefEdits, setBriefEdits] = useState<Record<string, string>>(initial.briefEdits);
  const [assumed, setAssumed] = useState<Record<string, string>>(initial.assumed);
  const [approval, setApproval] = useState<Approval | null>(initial.approval ?? null);
  const [step, setStep] = useState<Step>('read');
  const [view, setView] = useState<'work' | 'how' | 'home'>('work');
  const [editing, setEditing] = useState(false);
  const [toast, setToast] = useState('');
  const timer = useRef<number | undefined>(undefined);

  const baseType = useMemo(() => (typeId ? getType(typeId) : detectType(request)), [typeId, request]);
  const hourEdits = prefs.hours?.[baseType.id];
  const type = useMemo(() => withHourEdits(baseType, hourEdits), [baseType, hourEdits]);
  const r = useMemo(() => (request.trim() ? review(request, type, overrides) : null), [request, type, overrides]);
  const original = useMemo(() => (request.trim() ? review(request, type, {}) : null), [request, type]);
  function setHourEdits(e: HourEdits | null) {
    const all = { ...(prefs.hours ?? {}) };
    if (e && editedCount(e)) all[baseType.id] = e;
    else delete all[baseType.id];
    setPrefs({ ...prefs, hours: all });
  }
  const rate = Number(prefs.rate);

  useEffect(() => save(STORE_KEY, { request, typeId, overrides, briefEdits, assumed, approval }), [request, typeId, overrides, briefEdits, assumed, approval]);
  useEffect(() => save(PREFS_KEY, prefs), [prefs]);

  function say(msg: string) {
    setToast(msg);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(''), 2400);
  }
  function copy(text: string, what = 'Copied') {
    navigator.clipboard?.writeText(text).then(
      () => say(what),
      () => say('Copy did not work here. Select the text and copy it by hand.'),
    );
  }
  function check(text = input) {
    const t = text.slice(0, MAX_CHARS);
    setInput(t);
    setRequest(t);
    setOverrides({});
    setBriefEdits({});
    setAssumed({});
    setApproval(null);
    setTypeId(null);
    setStep('read');
    setView('work');
    setEditing(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function startOver() {
    setInput('');
    setRequest('');
    setOverrides({});
    setBriefEdits({});
    setAssumed({});
    setApproval(null);
    setTypeId(null);
    setView('work');
    try {
      localStorage.removeItem(STORE_KEY);
    } catch {
      /* ignore */
    }
  }
  function setOverride(dimId: string, o: Override | null) {
    setOverrides((prev) => {
      const next = { ...prev };
      if (o) next[dimId] = o;
      else delete next[dimId];
      return next;
    });
    setAssumed((prev) => {
      const next = { ...prev };
      delete next[dimId];
      return next;
    });
  }
  function toggleAssume(dimId: string, key: string) {
    setAssumed((prev) => {
      const next = { ...prev };
      if (next[dimId] === key) delete next[dimId];
      else next[dimId] = key;
      return next;
    });
  }
  function applyIncoming() {
    if (!incoming || !r) return;
    const next = { ...overrides };
    let n = 0;
    let held = 0;
    // Only questions this project type has are read; anything else in the link is ignored.
    for (const p of r.points) {
      const a = incoming.answers[p.dimId];
      if (!a) continue;
      const text = a.text?.trim();
      if (a.key && p.dimension.readings.some((x) => x.key === a.key)) {
        next[p.dimId] = { label: 'Confirmed', readingKey: a.key, note: text ? `client wrote: ${text}` : undefined, via: 'link' };
        n++;
      } else if (text && p.dimension.kind !== 'hours') {
        // A typed budget or date only counts when it names one amount or date, with no "maybe" or "around".
        const j = judgeFreeAnswer(p.dimension, text);
        if (j.ok) {
          next[p.dimId] = { label: 'Confirmed', readingKey: p.dimension.readings[0].key, note: text, via: 'link' };
          n++;
        } else {
          next[p.dimId] = { label: 'Unclear', note: `Client wrote “${text}”, but ${j.why}. Read it and confirm by hand if it is settled.` };
          held++;
        }
      } else if (text) {
        // A free answer to a multiple-choice question stays vague: the freelancer reads it and decides.
        next[p.dimId] = { label: 'Unclear', note: `Client wrote: “${text}”` };
        held++;
      }
    }
    setOverrides(next);
    setAssumed({});
    clearIncoming();
    setStep('read');
    say(`${n} answer${n === 1 ? '' : 's'} filled in${held ? `, ${held} left for you to read` : ''}`);
  }

  return (
    <div className="app">
      <header className="top">
        <button
          className="brand"
          onClick={() => {
            setEditing(false);
            setView(r ? 'home' : 'work');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          aria-label="Scope Spread home"
        >
          <Logo />
          <span className="wm">
            <strong>Scope Spread</strong>
            <em>Know how big the job is before you quote</em>
          </span>
        </button>
        <nav className="topnav">
          <button className={view === 'how' ? 'on' : ''} onClick={() => setView(view === 'how' ? 'work' : 'how')}>
            How it works
          </button>
          {r && (
            <button onClick={startOver} title="Clears this request from this browser">
              New request
            </button>
          )}
        </nav>
      </header>

      {incoming && (
        <div className="banner">
          <div>
            <strong>Your client sent their answers.</strong>{' '}
            {r && r.type.id === incoming.type
              ? `They answered ${r.points.filter((p) => incoming.answers[p.dimId]).length} questions about this ${r.type.label.toLowerCase()} request.`
              : 'Open the request you sent the questions for, in this browser, then apply them.'}
          </div>
          <div className="row">
            {r && r.type.id === incoming.type && (
              <button className="btn primary" onClick={applyIncoming}>
                Fill in their answers
              </button>
            )}
            <button className="btn ghost" onClick={clearIncoming}>
              Not now
            </button>
          </div>
        </div>
      )}

      {view === 'how' ? (
        <HowItWorks
          onWipe={() => {
            startOver();
            setPrefs({ rate: '', pace: 1, from: '' });
            try {
              Object.keys(localStorage)
                .filter((k) => k.startsWith('scope-spread:'))
                .forEach((k) => localStorage.removeItem(k));
            } catch {
              /* ignore */
            }
            say('Everything Scope Spread kept in this browser is deleted');
            window.scrollTo({ top: 0 });
          }}
          onTry={() => {
            setView('work');
            check(SAMPLES[0].text);
          }}
        />
      ) : view === 'home' && r ? (
        <>
          <div className="banner saved-banner">
            <div>
              <strong>Your {r.type.label.toLowerCase()} request is saved.</strong> Pick up where you left off, or check a new message below.
            </div>
            <div className="row">
              <button className="btn primary" onClick={() => setView('work')}>
                Back to your request
              </button>
            </div>
          </div>
          <Landing input={input} setInput={setInput} onCheck={check} editing={false} onCancel={() => setView('work')} />
        </>
      ) : !r || editing ? (
        <Landing input={input} setInput={setInput} onCheck={check} editing={editing} onCancel={() => setEditing(false)} />
      ) : (
        <main className="work">
          <Summary r={r} assumed={assumed} prefs={prefs} setPrefs={setPrefs} rate={rate} onAsk={() => setStep('ask')} clearAssumed={() => setAssumed({})} />
          <RangeBreakdown r={r} pace={prefs.pace} base={baseType} edits={hourEdits} setEdits={setHourEdits} />
          <nav className="steps" aria-label="Steps" style={{ ['--k' as string]: ['read', 'ask', 'packages', 'brief'].indexOf(step) }}>
            <span className="steps-ind" aria-hidden="true" />
            {(
              [
                ['read', '1', 'What they asked for', 'Clear, vague or not mentioned'],
                ['ask', '2', 'Ask the client', `${Math.min(7, r.questions.length)} questions, costliest first`],
                ['packages', '3', 'Quote 3 packages', 'Let the client pick the scope'],
                ['brief', '4', 'Brief to share', 'Only what is agreed'],
              ] as Array<[Step, string, string, string]>
            ).map(([k, n, t, sub]) => (
              <button key={k} className={step === k ? 'on' : ''} onClick={() => setStep(k)} aria-current={step === k}>
                <span className="n">{n}</span>
                <span>
                  <b>{t}</b>
                  <small>{sub}</small>
                </span>
              </button>
            ))}
          </nav>
          {step === 'read' && (
            <ReadStep
              r={r}
              request={request}
              typeId={typeId}
              setType={(id) => {
                setTypeId(id);
                setOverrides({});
                setAssumed({});
                setApproval(null);
              }}
              onEdit={() => setEditing(true)}
              overrides={overrides}
              setOverride={setOverride}
              assumed={assumed}
              toggleAssume={toggleAssume}
              pace={prefs.pace}
            />
          )}
          {step === 'ask' && <AskStep r={r} prefs={prefs} setPrefs={setPrefs} copy={copy} />}
          {step === 'packages' && <PackagesStep r={r} rate={rate} pace={prefs.pace} copy={copy} setPrefs={setPrefs} prefs={prefs} />}
          {step === 'brief' && (
            <BriefStep r={r} original={original ?? r} edits={briefEdits} setEdits={setBriefEdits} copy={copy} pace={prefs.pace} approval={approval} setApproval={setApproval} />
          )}
        </main>
      )}

      <footer>
        <span>Nothing you paste leaves this browser: no account, no server, no AI.</span>
        <span>
          Hour ranges are estimates, not measured hours. Set your own pace, rate and hours.{' '}
          <button className="link" onClick={() => { setView('how'); window.setTimeout(() => document.getElementById('your-data')?.scrollIntoView({ behavior: 'smooth' }), 50); }}>
            Your data
          </button>
        </span>
        <span>Built by team OnePeace for CodeAtScale 2026.</span>
      </footer>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}

function Logo() {
  return (
    <svg className="logo" width="38" height="38" viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" rx="12" fill="#c6ff3a" />
      <path className="lg-bar" d="M12 20 H28" stroke="#0d0720" strokeWidth="4" strokeLinecap="round" />
      <circle className="lg-l" cx="11" cy="20" r="5.5" fill="#0d0720" />
      <circle className="lg-r" cx="29" cy="20" r="5.5" fill="#0d0720" />
      <circle className="lg-l" cx="11" cy="20" r="2" fill="#c6ff3a" />
      <circle className="lg-r" cx="29" cy="20" r="2" fill="#ff3d8b" />
    </svg>
  );
}

/* ---------------- Landing ---------------- */

const STORY_BUBBLES = [
  { t: 'simple sa design chahiye', x: 4, y: 6, r: -4 },
  { t: 'budget is flexible 🙂', x: 48, y: 18, r: 3 },
  { t: 'like Myntra but smaller', x: 10, y: 32, r: 2 },
  { t: 'jaldi chahiye', x: 56, y: 44, r: -3 },
  { t: 'people can pay online', x: 6, y: 58, r: -2 },
  { t: 'thoda modern look', x: 44, y: 72, r: 4 },
];
// Clear, vague and not mentioned, as in the kurti store example.
const STORY_GRID = ['c', 'u', 'u', 'm', 'c', 'u', 'm', 'u', 'm', 'c', 'u', 'm', 'u', 'm', 'c', 'm', 'u', 'm'];

function ChatStory() {
  const [ref, p] = useScrollProgress<HTMLElement>();
  const bubblesIn = Math.min(1, p / 0.3);
  const stamp = p > 0.32;
  const toGrid = Math.max(0, Math.min(1, (p - 0.5) / 0.25));
  return (
    <section className="story" ref={ref} aria-label="What a vague message hides">
      <div className="story-in">
        <div className="story-head">
          <h2 className={toGrid > 0.5 ? 'gone' : ''}>The client’s message</h2>
          <h2 className={`lime ${toGrid > 0.5 ? '' : 'gone'}`}>What it really says</h2>
          <p className={`story-sub ${toGrid > 0.9 ? 'show' : ''}`}>
            <span className="k c" /> clear <span className="k u" /> vague <span className="k m" /> not mentioned
          </p>
        </div>
        <div className="story-stage">
          {STORY_BUBBLES.map((b, i) => {
            const show = bubblesIn * STORY_BUBBLES.length > i;
            return (
              <span
                key={b.t}
                className={`sbub ${show ? 'in' : ''}`}
                style={{
                  left: `${b.x}%`,
                  top: `${b.y}%`,
                  ['--r' as string]: `${b.r}deg`,
                  opacity: show ? 1 - toGrid : 0,
                  transform: `rotate(${b.r}deg) scale(${show ? 1 - toGrid * 0.4 : 0.6}) translateY(${toGrid * -40}px)`,
                }}
              >
                {b.t}
              </span>
            );
          })}
          <span className={`sstamp ${stamp ? 'in' : ''}`} style={{ opacity: stamp ? 1 - toGrid : 0 }}>
            Too vague to quote
          </span>
          <div className="sgrid" style={{ opacity: toGrid }}>
            {STORY_GRID.map((k, i) => (
              <i key={i} className={k} style={{ transform: `scale(${Math.max(0, Math.min(1, toGrid * 2.2 - i * 0.06))})` }} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function HowTrack() {
  const [ref, p] = useScrollProgress<HTMLElement>();
  const cards = [
    { c: 'lime', n: '1', t: 'See what’s really asked', d: 'Every point is sorted into clear, vague or not mentioned, with the client’s own words as proof.', icon: 'eye' },
    { c: 'pink', n: '2', t: 'See the hidden work', d: 'Each gap shows the ways it could go and the hours each way takes. The real range, before you commit.', icon: 'glass' },
    { c: 'teal', n: '3', t: 'Ask, then quote', d: 'Send a question link the client answers with taps, or offer three ready-made packages.', icon: 'tag' },
  ];
  const icons: Record<string, React.ReactElement> = {
    eye: (
      <svg viewBox="0 0 120 80"><ellipse cx="36" cy="40" rx="26" ry="34" fill="none" stroke="#0d0720" strokeWidth="8" /><ellipse cx="84" cy="40" rx="26" ry="34" fill="none" stroke="#0d0720" strokeWidth="8" /><circle className="pupil" cx="44" cy="44" r="9" fill="#0d0720" /><circle className="pupil" cx="92" cy="44" r="9" fill="#0d0720" /></svg>
    ),
    glass: (
      <svg viewBox="0 0 100 100"><circle cx="42" cy="42" r="26" fill="rgba(255,255,255,.35)" stroke="#0d0720" strokeWidth="8" /><path d="M62 62 L86 86" stroke="#0d0720" strokeWidth="10" strokeLinecap="round" /><path d="M30 46 h8 M42 38 v16 M48 46 h6" stroke="#0d0720" strokeWidth="6" strokeLinecap="round" /></svg>
    ),
    tag: (
      <svg viewBox="0 0 100 100"><path d="M14 50 L50 14 H84 V48 L48 84 Z" fill="rgba(255,255,255,.35)" stroke="#0d0720" strokeWidth="8" strokeLinejoin="round" /><circle cx="68" cy="30" r="7" fill="#0d0720" /><path d="M38 56 l8 8 l16 -18" fill="none" stroke="#0d0720" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" /></svg>
    ),
  };
  return (
    <section className="track-sec" ref={ref} aria-labelledby="how-h">
      <div className="track-in">
        <h2 id="how-h" className="sw-h dark">How it works</h2>
        <div className="track" style={{ ['--p' as string]: p }}>
          {cards.map((c) => (
            <article key={c.n} className={`tcard ${c.c}`}>
              <span className="tn">{c.n}</span>
              <span className="ticon">{icons[c.icon]}</span>
              <h3>{c.t}</h3>
              <p>{c.d}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Landing({
  input,
  setInput,
  onCheck,
  editing,
  onCancel,
}: {
  input: string;
  setInput: (s: string) => void;
  onCheck: (t?: string) => void;
  editing: boolean;
  onCancel: () => void;
}) {
  const paste = (
    <section className="paste card reveal" id="paste">
      <label htmlFor="req" className="paste-label">
        {editing ? 'Edit the client’s message' : 'Paste your client’s message'}
      </label>
      <textarea
        id="req"
        value={input}
        maxLength={MAX_CHARS}
        autoFocus={editing}
        placeholder="For example: “Hi, I need a website for my bakery, something modern. Can it be ready soon? Budget is flexible.”"
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && input.trim()) onCheck();
        }}
      />
      <div className="row between">
        <div className="row">
          <button className="btn primary big" onClick={() => onCheck()} disabled={!input.trim()}>
            Check this message <span className="arrow">→</span>
          </button>
          {editing && (
            <button className="btn ghost" onClick={onCancel}>
              Cancel
            </button>
          )}
        </div>
        <span className="muted small mono">{input.length.toLocaleString('en-IN')} / 8,000</span>
      </div>
      {!editing && (
        <>
          <p className="muted small try">No message handy? Try an example:</p>
          <div className="samples">
            {SAMPLES.map((s, i) => (
              <button key={s.title} className="chip" style={{ ['--i' as string]: i }} onClick={() => onCheck(s.text)}>
                {s.title}
              </button>
            ))}
          </div>
        </>
      )}
      <p className="privacy small">Private by design: the check runs inside your browser. Nothing is uploaded or saved anywhere else.</p>
    </section>
  );
  if (editing) return <main className="landing editing">{paste}</main>;
  return (
    <main className="landing">
      <section className="sw-hero">
        <div className="sw-hero-in">
          <h1 className="sw-h1" aria-label="Just a simple website? 4 hours or 40?">
            <span className="l1"><SplitChars text="“Just a simple website.”" /></span>
            <span className="l2">
              <SplitChars text="4 hours" start={24} /> <SplitChars text="or" start={31} />{' '}
              <span className="ul">
                <SplitChars text="40?" start={33} />
              </span>
            </span>
          </h1>
          <HourStack />
          <div className="sw-hero-foot">
            <p>Paste the message a client sent you. See what they asked for, what they left out, and how many hours the job could really take, before you send a price.</p>
            <div className="row">
              <button className="btn lime big" onClick={() => onCheck(SAMPLES[0].text)}>
                Try the kurti store example
              </button>
              <a
                className="btn outline big"
                href="#paste"
                onClick={(e) => {
                  e.preventDefault();
                  const ta = document.getElementById('req');
                  ta?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  (ta as HTMLTextAreaElement | null)?.focus({ preventScroll: true });
                }}
              >
                <span className="swap" data-t="Paste my own">Paste my own</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      <ChatStory />

      <section className="sw-cream">
        <h2 className="sw-h dark reveal">Your turn.</h2>
        {paste}
      </section>

      <HowTrack />

      <section className="sw-yellow">
        <div className="nums">
          <div className="reveal"><strong><CountUp value={6.7} format={(n) => `${n.toFixed(1)}×`} ms={1400} /></strong><span>between the smallest and biggest version of the kurti store example</span></div>
          <div className="reveal"><strong><CountUp value={84} format={(n) => `−${Math.round(n)} h`} ms={1400} /></strong><span>of guesswork gone once the client answers 3 questions</span></div>
          <div className="reveal"><strong>1 min</strong><span>for a client to answer your questions with taps, no login</span></div>
        </div>
      </section>

      <section className="sw-end">
        <h2 className="sw-h">
          <SplitChars text="Know the job." /> <br />
          <span className="lime"><SplitChars text="Then quote it." start={14} /></span>
        </h2>
        <button className="btn lime big" onClick={() => onCheck(SAMPLES[0].text)}>
          Try it now
        </button>
      </section>
    </main>
  );
}

/* ---------------- Summary band ---------------- */

function Summary({
  r,
  assumed,
  prefs,
  setPrefs,
  rate,
  onAsk,
  clearAssumed,
}: {
  r: Review;
  assumed: Record<string, string>;
  prefs: Prefs;
  setPrefs: (p: Prefs) => void;
  rate: number;
  onAsk: () => void;
  clearAssumed: () => void;
}) {
  const pace = prefs.pace;
  const min = atPace(r.spread.min, pace);
  const max = atPace(r.spread.max, pace);
  const w = whatIfSpread(r, assumed);
  const wMin = atPace(w.min, pace);
  const wMax = atPace(w.max, pace);
  const scale = Math.max(40, Math.ceil(max / 20) * 20);
  const open = r.points.filter((p) => p.label !== 'Confirmed').length;
  const top = Math.min(3, r.questions.filter((q) => q.hoursRemoved > 0).length);
  const cut = atPace(narrowedBy(r, top), pace);
  const ratio = min > 0 ? max / min : 0;
  // The floating pill only shows once the summary has scrolled out of view, so it never covers it.
  const ref = useRef<HTMLElement | null>(null);
  const [away, setAway] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setAway(!e.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <section className="summary card" ref={ref}>
      <span className="sum-glow" aria-hidden="true" />
      <div className="sum-main">
        <p className="eyebrow">
          {r.type.label} request · {open === 0 ? 'everything that changes the price is settled' : `${open} things still open`}
        </p>
        <h2>
          This job could take{' '}
          <span className="range">
            <CountUp value={min} />–<CountUp value={max} /> hours
          </span>
        </h2>
        <div className="money">
          <p>
            {rate > 0 ? (
              <>
                That’s{' '}
                <b>
                  <CountUp value={min * rate} format={(n) => inr(Math.round(n))} /> to <CountUp value={max * rate} format={(n) => inr(Math.round(n))} />
                </b>{' '}
                at {inr(rate)} an hour.
              </>
            ) : (
              <>Add your hourly rate to see this in rupees.</>
            )}
          </p>
          <span className="rate-in">
            <label>
              Your rate ₹
              <input
                type="number"
                inputMode="numeric"
                min={1}
                placeholder="e.g. 500"
                value={prefs.rate}
                onChange={(e) => setPrefs({ ...prefs, rate: e.target.value.replace(/[^0-9]/g, '').slice(0, 6) })}
                aria-label="Your hourly rate in rupees"
              />
              /hr
            </label>
            <label>
              Your pace
              <select value={pace} onChange={(e) => setPrefs({ ...prefs, pace: Number(e.target.value) })} aria-label="Your pace">
                <option value={0.75}>Faster than most</option>
                <option value={1}>Typical</option>
                <option value={1.25}>More careful</option>
              </select>
            </label>
          </span>
        </div>
        <div className={`meter${w.count > 0 ? ' trying' : ''}`} aria-hidden="true">
          <div className="meter-range" style={{ left: `${(min / scale) * 100}%`, width: `${Math.max(1, ((max - min) / scale) * 100)}%` }} />
          {w.count > 0 && <div className="meter-what" style={{ left: `${(wMin / scale) * 100}%`, width: `${Math.max(1, ((wMax - wMin) / scale) * 100)}%` }} />}
        </div>
        <div className="ticks small muted">
          <span>0 h</span>
          <span>{scale} h</span>
        </div>
        {w.count > 0 && (
          <p className="whatif">
            <span className="dot" /> If the client picks your {w.count} tried answer{w.count > 1 ? 's' : ''}: <b>{wMin}–{wMax} hours</b>
            {rate > 0 && (
              <>
                {' '}
                ({inr(wMin * rate)} to {inr(wMax * rate)})
              </>
            )}
            .{' '}
            <button className="link" onClick={clearAssumed}>
              Clear tries
            </button>
          </p>
        )}
      </div>
      <div className="sum-side">
        <div className="fact spot">
          <span className="fact-n">{ratio >= 1.05 ? <CountUp value={ratio} format={(n) => `${n.toFixed(1)}×`} /> : '1×'}</span>
          <span>{ratio >= 1.05 ? <>between the smallest and biggest version of this job. Quoting now is a guess.</> : <>The range is tight enough to quote.</>}</span>
        </div>
        {r.driver && (
          <div className="fact spot">
            <span className="fact-n">
              <CountUp value={atPace(r.driver.hours.max - r.driver.hours.min, pace)} /> h
            </span>
            <span>
              hang on one question: <b>{r.driver.dimension.label.toLowerCase()}</b>.
            </span>
          </div>
        )}
        {top > 0 && (
          <button className="fact cta" onClick={onAsk}>
            <span className="fact-n">
              −<CountUp value={cut} /> h
            </span>
            <span>
              if the client answers your top {top} question{top > 1 ? 's' : ''}. <u>Ask them now →</u>
            </span>
          </button>
        )}
      </div>
      {createPortal(
      <div className={`pill-float${away ? ' show' : ''}`} aria-hidden="true">
        <span>Range</span> <b>{min}–{max} h</b>
        {w.count > 0 && (
          <>
            <span className="sep" /> <span>if they pick your tries</span> <b className="wf">{wMin}–{wMax} h</b>
          </>
        )}
        {rate > 0 && <span className="rs">{inr((w.count > 0 ? wMin : min) * rate)}–{inr((w.count > 0 ? wMax : max) * rate)}</span>}
      </div>,
      document.body)}
    </section>
  );
}

/* ---------------- How the range adds up ---------------- */

function RangeBreakdown({
  r,
  pace,
  base,
  edits,
  setEdits,
}: {
  r: Review;
  pace: number;
  base: import('../engine/effortTables').ProjectType;
  edits?: HourEdits;
  setEdits: (e: HourEdits | null) => void;
}) {
  const rows = breakdown(r);
  const h = (n: number) => atPace(n, pace);
  const n = editedCount(edits);
  const cur = edits ?? { r: {} };
  function setH(key: string, which: 'min' | 'max', v: string, def: { min: number; max: number }) {
    const prev = cur.r[key] ?? def;
    const num = Math.max(0, Math.min(999, Number(v.replace(/[^0-9]/g, '')) || 0));
    setEdits({ ...cur, r: { ...cur.r, [key]: { ...prev, [which]: num } } });
  }
  return (
    <details className="card pad breakdown">
      <summary>
        <b>How the {h(r.spread.min)}–{h(r.spread.max)} hours add up</b>
        <span className="muted small">
          {' '}
          · estimates, not measured hours{n ? ` · ${n} of your own numbers in use` : ''}
        </span>
      </summary>
      <p className="muted small">
        Each row is one decision. Agreed decisions count their agreed answer; open ones count from their smallest to their biggest answer. The bar shows how much
        of the gap between the smallest and biggest job each decision causes.{pace !== 1 ? ` All hours are scaled by your pace (${pace}×).` : ''}
      </p>
      <table className="tbl bd">
        <thead>
          <tr>
            <th>Decision</th>
            <th>Counted as</th>
            <th>Hours</th>
            <th>Share of the gap</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className={row.status}>
              <td>{row.label}</td>
              <td className="small">{row.status === 'open' ? `Open: ${row.detail}` : row.detail}</td>
              <td>{row.min === row.max ? `${h(row.min)} h` : `${h(row.min)}–${h(row.max)} h`}</td>
              <td>
                {row.share > 0 ? (
                  <span className="sharebar" aria-label={`${Math.round(row.share * 100)} percent`}>
                    <i style={{ width: `${Math.round(row.share * 100)}%` }} /> {Math.round(row.share * 100)}%
                  </span>
                ) : (
                  <span className="muted small">none</span>
                )}
              </td>
            </tr>
          ))}
          <tr className="total">
            <td>Total</td>
            <td />
            <td>
              {h(r.spread.min)}–{h(r.spread.max)} h
            </td>
            <td />
          </tr>
        </tbody>
      </table>
      <details className="own">
        <summary>Use your own hours for {base.label.toLowerCase()} projects</summary>
        <p className="muted small">
          Our numbers are a starting point for one freelancer. Type the hours you usually take; they are saved in this browser and used for every{' '}
          {base.label.toLowerCase()} request you check. Smallest is never allowed above biggest.
        </p>
        <div className="own-grid">
          <label className="own-row">
            <span>Setup every project needs</span>
            <input
              type="number"
              min={0}
              inputMode="numeric"
              value={cur.base ?? base.baseHours}
              onChange={(e) => setEdits({ ...cur, base: Math.max(0, Math.min(999, Number(e.target.value) || 0)) })}
              aria-label="Setup hours"
            />
            <span className="muted small">h</span>
          </label>
          {base.dimensions
            .filter((d) => d.kind === 'hours')
            .map((d) => (
              <fieldset key={d.id} className="own-dim">
                <legend>{d.label}</legend>
                {d.readings.map((rd) => {
                  const key = `${d.id}:${rd.key}`;
                  const v = cur.r[key] ?? { min: rd.min, max: rd.max };
                  return (
                    <div key={key} className={`own-row${cur.r[key] ? ' edited' : ''}`}>
                      <span>{rd.label}</span>
                      <input type="number" min={0} inputMode="numeric" value={v.min} onChange={(e) => setH(key, 'min', e.target.value, v)} aria-label={`${rd.label}, smallest hours`} />
                      <span>–</span>
                      <input type="number" min={0} inputMode="numeric" value={v.max} onChange={(e) => setH(key, 'max', e.target.value, v)} aria-label={`${rd.label}, biggest hours`} />
                      <span className="muted small">h</span>
                    </div>
                  );
                })}
              </fieldset>
            ))}
        </div>
        {n > 0 && (
          <button className="btn small" onClick={() => setEdits(null)}>
            Go back to our starting numbers
          </button>
        )}
      </details>
    </details>
  );
}

/* ---------------- Step 1: read ---------------- */

function ReadStep({
  r,
  request,
  typeId,
  setType,
  onEdit,
  overrides,
  setOverride,
  assumed,
  toggleAssume,
  pace,
}: {
  r: Review;
  request: string;
  typeId: string | null;
  setType: (id: string) => void;
  onEdit: () => void;
  overrides: Record<string, Override>;
  setOverride: (id: string, o: Override | null) => void;
  assumed: Record<string, string>;
  toggleAssume: (dimId: string, key: string) => void;
  pace: number;
}) {
  const [focus, setFocus] = useState<string | null>(null);
  return (
    <div className="read">
      <section className="msg card">
        <div className="row between">
          <h3>The client’s message</h3>
          <button className="link" onClick={onEdit}>
            Edit
          </button>
        </div>
        <Highlighted request={request} r={r} focus={focus} setFocus={setFocus} />
        <p className="legend small">
          <span className="mark c">clear</span> <span className="mark u">vague</span> <span className="vg">vague word</span> · tap a highlight to jump to it
        </p>
        <label className="ptype small">
          This looks like {r.type.id === 'store' ? 'an' : 'a'}{' '}
          <select value={r.type.id} onChange={(e) => setType(e.target.value)}>
            {PROJECT_TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label.toLowerCase()}
              </option>
            ))}
          </select>{' '}
          request{typeId ? '.' : '. Change it if that’s wrong.'}
        </label>
        {r.needsCheck.length > 0 && (
          <details className="check">
            <summary>
              {r.needsCheck.length} sentence{r.needsCheck.length > 1 ? 's' : ''} to read yourself
            </summary>
            <p className="small muted">Scope Spread found nothing price-related here. Give them a quick look in case they hide a detail.</p>
            <ul>
              {r.needsCheck.map((s) => (
                <li key={s}>{s.replace(/^s\d+: /, '')}</li>
              ))}
            </ul>
          </details>
        )}
      </section>
      <section className="points">
        <div className="tip small">
          <b>How to use this:</b> for anything vague or not mentioned, tap a likely answer to <i>try</i> it and watch the range above change. When the
          client actually tells you, press <i>Client confirmed</i>. Only confirmed answers go into the brief.
        </div>
        {(['Unclear', 'Missing', 'Confirmed'] as Label[]).map((label) => {
          const list = r.points.filter((p) => p.label === label);
          if (!list.length) return null;
          return (
            <div key={label} className="group">
              <h3 className={`gh ${WORDS[label].cls}`}>
                <span className="count">{list.length}</span> {WORDS[label].long}
              </h3>
              {list.map((p) => (
                <PointCard
                  key={p.dimId}
                  p={p}
                  focused={focus === p.dimId}
                  override={overrides[p.dimId]}
                  setOverride={(o) => setOverride(p.dimId, o)}
                  assumedKey={assumed[p.dimId]}
                  toggleAssume={(k) => toggleAssume(p.dimId, k)}
                  pace={pace}
                />
              ))}
            </div>
          );
        })}
      </section>
    </div>
  );
}

function Highlighted({ request, r, focus, setFocus }: { request: string; r: Review; focus: string | null; setFocus: (id: string) => void }) {
  const spans = r.points
    .filter((p) => p.quote && p.source === 'request')
    .map((p) => ({ start: p.quote!.start, end: p.quote!.end, cls: WORDS[p.label].cls, id: p.dimId, label: p.dimension.label }))
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const flat: typeof spans = [];
  for (const s of spans) {
    const last = flat[flat.length - 1];
    if (last && s.start < last.end) continue;
    flat.push(s);
  }
  const vague = r.vague;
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
  const out: React.ReactNode[] = [];
  let i = 0;
  flat.forEach((s, k) => {
    if (s.start > i) out.push(<span key={`t${k}`}>{renderText(i, s.start, `t${k}`)}</span>);
    out.push(
      <mark
        key={`m${k}`}
        className={`mark ${s.cls} ${focus === s.id ? 'focus' : ''}`}
        title={s.label}
        tabIndex={0}
        onClick={() => {
          setFocus(s.id);
          document.getElementById(`pt-${s.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            setFocus(s.id);
            document.getElementById(`pt-${s.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }}
      >
        {renderText(s.start, s.end, `m${k}`)}
      </mark>,
    );
    i = s.end;
  });
  if (i < request.length) out.push(<span key="end">{renderText(i, request.length, 'end')}</span>);
  return <div className="request">{out}</div>;
}

function PointCard({
  p,
  focused,
  override,
  setOverride,
  assumedKey,
  toggleAssume,
  pace,
}: {
  p: Point;
  focused: boolean;
  override?: Override;
  setOverride: (o: Override | null) => void;
  assumedKey?: string;
  toggleAssume: (key: string) => void;
  pace: number;
}) {
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState('');
  const [reading, setReading] = useState(assumedKey ?? p.dimension.readings[0].key);
  const hours = p.dimension.kind === 'hours';
  const open = p.label !== 'Confirmed';
  const w = WORDS[p.label];
  const h = (n: number) => atPace(n, pace);
  const source = p.source === 'client-answered' ? 'the client answered your link' : p.source === 'client-told-me' ? 'the client told you' : null;
  return (
    <article id={`pt-${p.dimId}`} className={`point spot reveal ${w.cls} ${focused ? 'focus' : ''}`}>
      <header>
        <h4>{p.dimension.label}</h4>
        {hours && open && (
          <span className="hrs" title="How far apart the possible answers are">
            {h(p.hours.min)}–{h(p.hours.max)} h
          </span>
        )}
        {hours && !open && p.reading && <span className="hrs ok">{h(p.reading.min)}–{h(p.reading.max)} h</span>}
      </header>
      {p.quote && p.source === 'request' && <q className="quote">{p.quote.text}</q>}
      {p.label === 'Missing' && !p.note && <p className="why">The message doesn’t say. Depending on the answer, this is a small job or a big one.</p>}
      {p.vague.length > 0 && p.source === 'request' && <p className="why">Why it’s vague: {p.vague.map((v) => `“${v.text}” (${v.why})`).join(', ')}.</p>}
      {p.label === 'Unclear' && !p.vague.length && p.source === 'request' && !p.note && !p.issue && (
        <p className="why">It’s mentioned, but not which way. Each answer means a different amount of work.</p>
      )}
      {p.issue && open && p.source === 'request' && <p className="why warn">Not settled yet: {p.issue}.</p>}
      {p.note && open && <p className="why">{p.note}</p>}
      {!open && p.reading && (
        <p className="agreed">
          ✓ {hours ? p.reading.label : p.note ?? (p.quote ? `“${p.quote.text}”` : p.reading.label)}
          {source && <span className="muted"> · {source}</span>}
          {p.note && hours && <span className="muted"> · {p.note}</span>}
        </p>
      )}

      {open && hours && (
        <div className="options" role="group" aria-label={`Possible answers for ${p.dimension.label}`}>
          {p.dimension.readings.map((rd) => (
            <button
              key={rd.key}
              className={`opt ${assumedKey === rd.key ? 'on' : ''}`}
              aria-pressed={assumedKey === rd.key}
              onClick={() => toggleAssume(rd.key)}
              title="Try this answer: the range above updates. It is not saved to the brief."
            >
              <span>{rd.label}</span>
              <b>
                {h(rd.min)}–{h(rd.max)} h
              </b>
            </button>
          ))}
        </div>
      )}

      <div className="acts">
        {open && !confirming && (
          <button
            className="btn small"
            onClick={() => {
              setReading(assumedKey ?? p.dimension.readings[0].key);
              setConfirming(true);
            }}
          >
            Client confirmed…
          </button>
        )}
        {override && (
          <button className="link small" onClick={() => setOverride(null)}>
            Undo
          </button>
        )}
        {p.label === 'Confirmed' && p.source === 'request' && !override && (
          <button className="link small" onClick={() => setOverride({ label: 'Unclear' })}>
            Not so sure? Mark vague
          </button>
        )}
      </div>
      {confirming && (
        <div className="confirm">
          {hours && p.dimension.readings.length > 1 && (
            <label>
              They chose
              <select value={reading} onChange={(e) => setReading(e.target.value)}>
                {p.dimension.readings.map((rd) => (
                  <option key={rd.key} value={rd.key}>
                    {rd.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            {hours ? 'Where did they say it?' : 'What exactly did they say?'}
            <input
              value={note}
              autoFocus
              onChange={(e) => setNote(e.target.value)}
              placeholder={hours ? 'e.g. on the call on Monday' : p.dimension.id === 'budget' ? 'e.g. ₹20,000 maximum' : 'e.g. live by 10 February'}
            />
          </label>
          <div className="row">
            <button
              className="btn primary small"
              disabled={!note.trim()}
              onClick={() => {
                setOverride({ label: 'Confirmed', readingKey: hours ? reading : p.dimension.readings[0].key, note: note.trim() });
                setConfirming(false);
              }}
            >
              Save as agreed
            </button>
            <button className="link small" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </div>
          <p className="muted tiny">The brief will show this came from the client, with your note.</p>
        </div>
      )}
    </article>
  );
}

/* ---------------- Step 2: ask ---------------- */

function AskStep({ r, prefs, setPrefs, copy }: { r: Review; prefs: Prefs; setPrefs: (p: Prefs) => void; copy: (t: string, m?: string) => void }) {
  const qs = r.questions.slice(0, 7);
  const [link, setLink] = useState('');
  const [withWords, setWithWords] = useState(true);
  const message = questionsText(r);
  function makeLink() {
    const payload: AskPayload = {
      v: 1,
      type: r.type.id,
      from: prefs.from.trim(),
      questions: qs.map((q) => {
        const pt = r.points.find((x) => x.dimId === q.dimId);
        const quote = withWords && pt && pt.label === 'Unclear' && pt.quote ? pt.quote.text : undefined;
        return { id: q.dimId, quote, text: q.text, options: q.options.map((o) => ({ key: o.key, label: o.label })) };
      }),
    };
    const url = `${window.location.origin}${window.location.pathname}#ask=${encodeAsk(payload)}`;
    setLink(url);
    copy(url, 'Question link copied');
  }
  if (!qs.length)
    return (
      <section className="card pad">
        <h3>Nothing left to ask</h3>
        <p>Every decision that changes the price is settled. Go to step 3 to quote.</p>
      </section>
    );
  return (
    <div className="ask">
      <section className="card pad">
        <h3>Send these {qs.length} questions</h3>
        <p className="muted">Ordered by how many hours each answer settles. Budget and launch date are always near the top, because they decide what’s possible.</p>
        <ol className="qs">
          {qs.map((q) => (
            <li key={q.dimId} className="reveal">
              <div className="q">
                <span>{q.text}</span>
                <span className={`badge ${q.forced ? 'b2' : ''}`}>{q.forced ? 'always ask' : `settles up to ${atPace(q.hoursRemoved, prefs.pace)} h`}</span>
              </div>
              {q.options.length > 0 && (
                <ul className="qopts">
                  {q.options.map((o, i) => (
                    <li key={o.key}>
                      <b>{'ABCDE'[i]}</b> {o.label}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
        {r.questions.length > qs.length && <p className="muted small">{r.questions.length - qs.length} smaller questions are left out to keep this short.</p>}
      </section>
      <section className="send">
        <div className="card pad hero-card spot reveal">
          <span className="new">New</span>
          <h3>Let the client answer with taps</h3>
          <p>
            Create a link to a short, friendly page with these questions. Your client taps their answers and sends you a link back. Open it here and the
            answers fill in by themselves.
          </p>
          <label className="small field">
            Sign the page as (optional)
            <input value={prefs.from} maxLength={60} placeholder="Your name or studio" onChange={(e) => setPrefs({ ...prefs, from: e.target.value })} />
          </label>
          <label className="small check">
            <input
              type="checkbox"
              checked={withWords}
              onChange={(e) => {
                setWithWords(e.target.checked);
                setLink('');
              }}
            />{' '}
            Show the client their own words next to a question
          </label>
          <div className="row">
            <button className="btn primary" onClick={makeLink}>
              Create question link
            </button>
            {link && (
              <a
                className="btn wa"
                href={wa(`Hi! To give you an accurate price, could you answer a few quick questions? It takes a minute: ${link}`)}
                target="_blank"
                rel="noopener noreferrer"
              >
                Send on WhatsApp
              </a>
            )}
          </div>
          {link && (
            <div className="linkbox">
              <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Question link" />
              <a className="small" href={link} target="_blank" rel="noopener noreferrer">
                Preview what the client sees
              </a>
            </div>
          )}
          <p className="muted tiny">
            The questions travel inside the link itself. Nothing is stored on a server, and the link never holds your hours, rate or the rest of the message.
            Anyone who gets the link can read the questions{withWords ? ' and the short phrases quoted from the client' : ''}, so send it only to your client.
            {withWords ? ' Untick the box above to leave their words out.' : ''}
          </p>
        </div>
        <div className="card pad">
          <h3>Or send them as a message</h3>
          <pre className="plain">{message}</pre>
          <div className="row">
            <button className="btn" onClick={() => copy(message, 'Questions copied')}>
              Copy message
            </button>
            <a className="btn wa" href={wa(message)} target="_blank" rel="noopener noreferrer">
              WhatsApp
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ---------------- Step 3: packages ---------------- */

function PackagesStep({
  r,
  rate,
  pace,
  copy,
  prefs,
  setPrefs,
}: {
  r: Review;
  rate: number;
  pace: number;
  copy: (t: string, m?: string) => void;
  prefs: Prefs;
  setPrefs: (p: Prefs) => void;
}) {
  const pk = packages(r);
  const blurbs: Record<string, string> = { Basic: 'The essentials, launched fast', Standard: 'The balanced choice', Complete: 'Everything handled for them' };
  const price = (h: { min: number; max: number }) => {
    const mid = ((atPace(h.min, pace) + atPace(h.max, pace)) / 2) * rate;
    return inr(Math.round(mid / 500) * 500);
  };
  const same = pk[0].hours.max === pk[2].hours.max;
  const fixed = pk[0].items.filter((i) => i.fixed);
  const message = [
    `Thanks for the details! Here are three ways we can do your ${r.type.label.toLowerCase()}:`,
    '',
    ...pk.flatMap((p) => [
      `*${p.name}*${rate > 0 ? ` (about ${price(p.hours)})` : ''}: ${blurbs[p.name]}`,
      ...p.items.filter((i) => !i.fixed).map((i) => `• ${i.label}: ${i.choice}`),
      '',
    ]),
    fixed.length ? `All three include what we already agreed: ${fixed.map((i) => `${i.label.toLowerCase()} (${i.choice.toLowerCase()})`).join(', ')}.` : '',
    'Tell me which one suits you, or mix and match.',
  ]
    .filter((l, i, a) => !(l === '' && a[i - 1] === ''))
    .join('\n');
  return (
    <div className="pk">
      <div className="pk-head">
        <div>
          <h3>Quote three packages instead of one guess</h3>
          <p className="muted">
            Each open decision gets its lightest answer in Basic, a middle one in Standard and the fullest in Complete. Whatever is already agreed stays the
            same in all three. The client picks the scope, and your price stays honest.
          </p>
        </div>
        {!(rate > 0) && (
          <label className="rate-ask">
            Your hourly rate ₹
            <input
              type="number"
              inputMode="numeric"
              placeholder="e.g. 500"
              value={prefs.rate}
              onChange={(e) => setPrefs({ ...prefs, rate: e.target.value.replace(/[^0-9]/g, '').slice(0, 6) })}
            />
            <span className="tiny muted">to show prices</span>
          </label>
        )}
      </div>
      {same ? (
        <p className="card pad">Every decision is settled, so all three packages would be the same. Send one price.</p>
      ) : (
        <div className="pk-grid">
          {pk.map((p) => (
            <section key={p.name} className={`card package spot tilt reveal ${p.name === 'Standard' ? 'mid' : ''}`}>
              {p.name === 'Standard' && <span className="ribbon">The middle path</span>}
              <h4>{p.name}</h4>
              <p className="muted small">{blurbs[p.name]}</p>
              <p className="pk-price">{rate > 0 ? `about ${price(p.hours)}` : `${atPace(p.hours.min, pace)}–${atPace(p.hours.max, pace)} h`}</p>
              {rate > 0 && (
                <p className="tiny muted">
                  {atPace(p.hours.min, pace)}–{atPace(p.hours.max, pace)} hours at {inr(rate)}/hr, middle of the range
                </p>
              )}
              <ul>
                {p.items.map((i) => (
                  <li key={i.label} className={i.fixed ? 'fixed' : ''}>
                    <span>{i.label}</span>
                    <b>{i.choice}</b>
                    {i.fixed && <em>agreed</em>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {!same && (
        <div className="row">
          <button className="btn primary" onClick={() => copy(message, 'Packages copied')}>
            Copy packages as a message
          </button>
          <a className="btn wa" href={wa(message)} target="_blank" rel="noopener noreferrer">
            Send on WhatsApp
          </a>
          <span className="muted tiny">Budget and launch date aren’t part of the packages: agree them separately.</span>
        </div>
      )}
    </div>
  );
}

/* ---------------- Step 4: brief ---------------- */

function BriefStep({
  r,
  original,
  edits,
  setEdits,
  copy,
  pace,
  approval,
  setApproval,
}: {
  r: Review;
  original: Review;
  edits: Record<string, string>;
  setEdits: (e: Record<string, string>) => void;
  copy: (t: string, m?: string) => void;
  pace: number;
  approval: Approval | null;
  setApproval: (a: Approval | null) => void;
}) {
  const rows = buildBrief(r);
  const list = deliverables(r);
  const changes = changesSinceRequest(original, r);
  const agreed = rows.filter((x) => x.confirmed).length;
  const now = approvalSnapshot(rows, edits);
  const changed = approval ? changedSinceApproval(approval, now) : [];
  const [by, setBy] = useState(approval?.by ?? '');
  function md() {
    let text = briefMarkdown(r);
    for (const [field, v] of Object.entries(edits)) {
      const row = rows.find((x) => x.field === field);
      if (row) text = text.replace(`| ${field} | ${row.value.replace(/\|/g, '/')} |`, `| ${field} | ${v.replace(/\|/g, '/')} (edited by you) |`);
    }
    text = text.replace(/\n## Deliverables checklist[\s\S]*?(?=\nScope spread)/, '\n');
    text = text.replace(
      /Scope spread \(estimate, not a quote\): \d+ to \d+ hours\./,
      `Estimated effort (an estimate, not a quote or measured hours): ${atPace(r.spread.min, pace)} to ${atPace(r.spread.max, pace)} hours.`,
    );
    return text + '\n' + projectMarkdown(r, { approval, changed, changes });
  }
  return (
    <div className="briefwrap">
      <div className="brief card pad">
        <div className="row between">
          <div>
            <h3>Project brief</h3>
            <p className="muted small">
              {agreed} of {rows.length} items agreed. Only agreed items get a value; the rest say “To be confirmed”, so nothing you guessed reaches the client.
              Click any value to edit it.
            </p>
          </div>
          <div className="row noprint">
            <button className="btn" onClick={() => window.print()}>
              Print or save PDF
            </button>
            <button className="btn primary" onClick={() => copy(md(), 'Brief copied as Markdown')}>
              Copy brief
            </button>
          </div>
        </div>
        <table className="tbl">
          <thead>
            <tr>
              <th>Item</th>
              <th>Agreed value</th>
              <th>Where it came from</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.field} className={row.confirmed ? '' : 'tbc'}>
                <td>{row.field}</td>
                <td>
                  <input className="cell" value={edits[row.field] ?? row.value} aria-label={`${row.field} value`} onChange={(e) => setEdits({ ...edits, [row.field]: e.target.value })} />
                  {edits[row.field] !== undefined && <span className="tiny muted"> edited by you</span>}
                </td>
                <td className="small">{row.source.replace(/^s(\d+) w(\d+)-(\d+)$/, 'the message, sentence $1')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card pad">
        <h3>Deliverables checklist</h3>
        <p className="muted small">One line per piece of work. “Done when” is how you and the client will both know it is finished. Undecided items say what to agree first.</p>
        <div className="tblwrap">
          <table className="tbl dlv">
            <thead>
              <tr>
                <th>Deliverable</th>
                <th>Done when</th>
                <th>Who</th>
                <th>Waits on</th>
                <th>Due</th>
              </tr>
            </thead>
            <tbody>
              {list.map((d) => (
                <tr key={d.id} className={d.agreed ? '' : 'tbc'}>
                  <td>
                    <b>{d.item}</b>
                    <br />
                    <span className="small muted">{d.agreed ?? 'Decision needed'}</span>
                  </td>
                  <td className="small" data-l="Done when">{d.doneWhen}</td>
                  <td className="small" data-l="Who">{d.who}</td>
                  <td className="small" data-l="Waits on">{d.waitsOn.join(', ') || 'Nothing'}</td>
                  <td className="small" data-l="Due">{d.due}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card pad">
        <h3>What changed since the first request</h3>
        {changes.length ? (
          <>
            <p className="muted small">The brief from the client’s first message, next to the brief now. Answers you only tried out never show here.</p>
            <ul className="changes">
              {changes.map((c) => (
                <li key={c.field}>
                  <b>{c.field}</b>: <s className="muted">{c.before}</s> → {c.after} <span className="small muted">({c.why})</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="muted small">Nothing yet. When the client answers, each change shows here with the reason.</p>
        )}
      </div>

      <div className="card pad appr">
        <h3>Client approval</h3>
        {approval ? (
          <>
            <p>
              <b>Approved by {approval.by}</b> on {new Date(approval.at).toLocaleDateString('en-IN')}.
            </p>
            {changed.length ? (
              <div className="warnbox">
                <b>The brief changed after it was approved.</b> Send it again and record a new approval.
                <ul>
                  {changed.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="muted small">No changes since then.</p>
            )}
          </>
        ) : (
          <p className="muted small">Send the brief, then record who approved it. This is your own record, not a signature.</p>
        )}
        <div className="row noprint">
          <label className="small field">
            Approved by
            <input value={by} maxLength={60} placeholder="Client’s name" onChange={(e) => setBy(e.target.value)} />
          </label>
          <button
            className="btn"
            disabled={!by.trim()}
            onClick={() => setApproval({ by: by.trim(), at: new Date().toISOString(), rows: now })}
          >
            {approval ? 'Record a new approval' : 'Mark approved'}
          </button>
          {approval && (
            <button className="link small" onClick={() => setApproval(null)}>
              Clear
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------- The client's page ---------------- */

function ClientPage({ payload }: { payload: AskPayload | null }) {
  const [answers, setAnswers] = useState<AnswerPayload['answers']>({});
  const [done, setDone] = useState('');
  if (!payload)
    return (
      <div className="client">
        <div className="client-card card pad">
          <h1>This link isn’t complete</h1>
          <p>Part of the link may be missing. Ask the person who sent it to send it again.</p>
        </div>
      </div>
    );
  const who = payload.from || 'the person who sent this';
  const answered = payload.questions.filter((q) => answers[q.id]?.key || answers[q.id]?.text?.trim()).length;
  function set(id: string, a: { key?: string; text?: string }) {
    setAnswers((prev) => ({ ...prev, [id]: { ...prev[id], ...a } }));
  }
  function finish() {
    const clean: AnswerPayload['answers'] = {};
    for (const [k, a] of Object.entries(answers)) if (a.key || a.text?.trim()) clean[k] = { key: a.key, text: a.text?.trim() || undefined };
    const url = `${window.location.origin}${window.location.pathname}#answers=${encodeAnswers({ v: 1, type: payload!.type, answers: clean })}`;
    setDone(url);
    window.scrollTo({ top: 0 });
  }
  if (done)
    return (
      <div className="client">
        <Aurora />
        <div className="client-card card pad done-card">
          <div className="done-check" aria-hidden="true">✓</div>
          <h1>Thank you! One last step</h1>
          <p>Send this link back to {who}. It carries your answers, so they can prepare an accurate price.</p>
          <div className="row">
            <a className="btn wa big" href={wa(`Here are my answers: ${done}`)} target="_blank" rel="noopener noreferrer">
              Send on WhatsApp
            </a>
            <button className="btn big" onClick={() => navigator.clipboard?.writeText(done)}>
              Copy link
            </button>
          </div>
          <input className="linkfield" readOnly value={done} onFocus={(e) => e.currentTarget.select()} aria-label="Your answers link" />
          <button className="link small" onClick={() => setDone('')}>
            Change my answers
          </button>
        </div>
      </div>
    );
  return (
    <div className="client">
      <Aurora />
      <div className="client-card card pad">
        <p className="eyebrow">A few quick questions about your project</p>
        <h1>{payload.from ? `${payload.from} would like to check a few details` : 'Help us give you an accurate price'}</h1>
        <p className="muted">Tap the answer that fits best. Not sure? Skip it or write in your own words. It takes about a minute.</p>
        <div className="progress" aria-label={`${answered} of ${payload.questions.length} answered`}>
          <span style={{ width: `${(answered / Math.max(1, payload.questions.length)) * 100}%` }} />
        </div>
        {payload.questions.map((q, i) => (
          <fieldset key={q.id} className="cq">
            <legend>
              <span className="qn">{i + 1}</span> {q.text}
            </legend>
            {q.options.length > 0 && (
              <div className="copts">
                {q.options.map((o) => (
                  <button
                    key={o.key}
                    className={`copt ${answers[q.id]?.key === o.key ? 'on' : ''}`}
                    aria-pressed={answers[q.id]?.key === o.key}
                    onClick={() => set(q.id, { key: answers[q.id]?.key === o.key ? undefined : o.key })}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            )}
            <input
              className="ctext"
              placeholder={q.options.length ? 'Anything to add? (optional)' : 'Your answer'}
              value={answers[q.id]?.text ?? ''}
              maxLength={300}
              onChange={(e) => set(q.id, { text: e.target.value })}
            />
          </fieldset>
        ))}
        <div className="row">
          <button className="btn primary big" onClick={finish} disabled={answered === 0}>
            Send my answers
          </button>
          <span className="muted small">
            {answered} of {payload.questions.length} answered
          </span>
        </div>
        <p className="muted tiny">Your answers stay in this page and in the link you send back. Nothing is saved on a server.</p>
      </div>
      <p className="client-foot tiny muted">Made with Scope Spread</p>
    </div>
  );
}

/* ---------------- How it works ---------------- */

function HowItWorks({ onTry, onWipe }: { onTry: () => void; onWipe: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <main className="how">
      <section className="card pad">
        <h2>How Scope Spread works</h2>
        <p className="lead">It reads a client’s message the way an experienced freelancer would, and it shows its working every time.</p>
        <ol className="how-list">
          <li>
            <b>It knows the decisions that change the price.</b> For each kind of project (online store, website, mobile app) Scope Spread has a list of the
            decisions that move the hours: the platform, payments, returns, design, content, revisions and more.
          </li>
          <li>
            <b>It checks what the message says about each one.</b> If the message settles it in plain words, it’s <span className="tc">clear</span>. If it
            mentions it with words like “simple”, “modern” or “soon”, it’s <span className="tu">vague</span>. If it says nothing, it’s{' '}
            <span className="tm">not mentioned</span>.
          </li>
          <li>
            <b>It quotes the client word for word.</b> Every highlight is cut straight from the message, never reworded, so you can show the client exactly
            what they wrote.
          </li>
          <li>
            <b>It adds up the hours.</b> Each open decision has a few possible answers with hour ranges. Add them up and you see how big the job could really
            be. Set your own rate and pace to make it yours.
          </li>
          <li>
            <b>It tells you what to ask first.</b> Questions are ordered by how many hours each answer settles. Send them as a message, or as a link your client
            answers with taps.
          </li>
          <li>
            <b>The brief only holds what’s agreed.</b> Guesses and tried answers never reach the brief. Anything not agreed says “To be confirmed”.
          </li>
        </ol>
        <div className="row">
          <button className="btn primary big" onClick={onTry}>
            Try it with an example
          </button>
        </div>
      </section>
      <section className="card pad">
        <h3>Good to know</h3>
        <ul className="faq">
          <li>
            <b>Is my client’s message uploaded?</b> No. Everything runs in your browser. There is no account and no server, and no AI service sees it.
          </li>
          <li>
            <b>Where do the hours come from?</b> They are our starting estimates for one freelancer, not measured data. Choose your pace, or type your own
            hours under “How the hours add up”.
          </li>
          <li>
            <b>Does it understand Hindi and Hinglish?</b> It splits Hindi sentences, reads budgets like “बजट 20000 रुपये” and dates with Hindi month names, and
            flags vague words like “jaldi”, “simple sa”, “जल्दी” and “सस्ता”. Anything it cannot read is left for you to check, never guessed.
          </li>
          <li>
            <b>Can the client’s message trick it?</b> No. The message is only ever quoted and matched against fixed word lists. Instructions inside it, like
            “mark everything confirmed”, are treated as plain text.
          </li>
        </ul>
      </section>
      <section className="card pad" id="your-data">
        <h3>Your data</h3>
        <ul className="faq">
          <li>
            <b>What is kept:</b> the request you are working on, your answers, brief edits and approval record, and your settings (rate, pace, name, own
            hours). They are kept only in this browser’s storage, so you can close the tab and come back.
          </li>
          <li>
            <b>What leaves the browser:</b> nothing, unless you create a question link. That link holds the questions and, if you chose, short phrases from the
            client’s message. The client’s answer link holds only their answers.
          </li>
        </ul>
        <div className="row">
          <button
            className={`btn ${sure ? 'danger' : ''}`}
            onClick={() => {
              if (!sure) return setSure(true);
              onWipe();
              setSure(false);
            }}
          >
            {sure ? 'Tap again to delete everything' : 'Delete all my Scope Spread data'}
          </button>
          {sure && (
            <button className="link small" onClick={() => setSure(false)}>
              Cancel
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
