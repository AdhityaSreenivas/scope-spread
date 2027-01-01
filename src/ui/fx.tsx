import { ReactNode, useEffect, useRef, useState } from 'react';

const reduce = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Page-wide motion: reveal on scroll, cursor spotlight on cards, tap ripples, scroll progress and gentle tilt.
 * Everything is CSS-driven; this hook only sets classes and CSS variables, so it stays light on phones.
 */
export function useGlobalFx() {
  useEffect(() => {
    const root = document.documentElement;
    // Reveal on scroll
    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              for (const e of entries) {
                if (e.isIntersecting) {
                  e.target.classList.add('in');
                  io?.unobserve(e.target);
                }
              }
            },
            { threshold: 0.08, rootMargin: '0px 0px -40px 0px' },
          )
        : null;
    const scan = () => {
      document.querySelectorAll('.reveal:not(.in):not([data-obs])').forEach((el, i) => {
        (el as HTMLElement).dataset.obs = '1';
        (el as HTMLElement).style.setProperty('--d', `${Math.min(i, 8) * 60}ms`);
        if (io && !reduce()) io.observe(el);
        else el.classList.add('in');
      });
    };
    scan();
    const mo = new MutationObserver(() => scan());
    mo.observe(document.body, { childList: true, subtree: true });

    // Spotlight and tilt follow the pointer
    const move = (e: PointerEvent) => {
      const t = (e.target as HTMLElement | null)?.closest?.('.spot, .tilt') as HTMLElement | null;
      if (!t) return;
      const r = t.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      t.style.setProperty('--mx', `${x}px`);
      t.style.setProperty('--my', `${y}px`);
      if (t.classList.contains('tilt') && !reduce() && e.pointerType === 'mouse') {
        const rx = ((y / r.height) - 0.5) * -6;
        const ry = ((x / r.width) - 0.5) * 6;
        t.style.setProperty('--rx', `${rx}deg`);
        t.style.setProperty('--ry', `${ry}deg`);
      }
    };
    const leave = (e: PointerEvent) => {
      const t = (e.target as HTMLElement | null)?.closest?.('.tilt') as HTMLElement | null;
      if (t && !t.contains(e.relatedTarget as Node)) {
        t.style.setProperty('--rx', '0deg');
        t.style.setProperty('--ry', '0deg');
      }
    };

    // Tap ripple on buttons and choices
    const down = (e: PointerEvent) => {
      const b = (e.target as HTMLElement | null)?.closest?.('.btn, .opt, .copt, .chip, .steps button, .fact.cta, .topnav button') as HTMLElement | null;
      if (!b || reduce()) return;
      const r = b.getBoundingClientRect();
      const s = document.createElement('span');
      const size = Math.max(r.width, r.height) * 2;
      s.className = 'ripple';
      s.style.width = s.style.height = `${size}px`;
      s.style.left = `${e.clientX - r.left - size / 2}px`;
      s.style.top = `${e.clientY - r.top - size / 2}px`;
      b.appendChild(s);
      setTimeout(() => s.remove(), 650);
    };

    // Scroll progress bar
    const scroll = () => {
      const h = root.scrollHeight - root.clientHeight;
      root.style.setProperty('--scroll', h > 0 ? String(root.scrollTop / h) : '0');
      root.classList.toggle('scrolled', root.scrollTop > 8);
    };

    document.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerout', leave, { passive: true });
    document.addEventListener('pointerdown', down, { passive: true });
    window.addEventListener('scroll', scroll, { passive: true });
    scroll();
    return () => {
      io?.disconnect();
      mo.disconnect();
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerout', leave);
      document.removeEventListener('pointerdown', down);
      window.removeEventListener('scroll', scroll);
    };
  }, []);
}

/** A number that rolls from its last value to the new one. */
export function CountUp({ value, format = (n: number) => String(Math.round(n)), ms = 700 }: { value: number; format?: (n: number) => string; ms?: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (reduce()) {
      setShown(value);
      from.current = value;
      return;
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.max(0, Math.min(1, (t - start) / ms));
      const e = 1 - Math.pow(1 - k, 3);
      setShown(a + (value - a) * e);
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      from.current = value;
    };
  }, [value, ms]);
  return <>{format(shown)}</>;
}

/** Words that rise and un-blur one after another. */
export function SplitWords({ children, className = '' }: { children: ReactNode[] | ReactNode; className?: string }) {
  const parts = Array.isArray(children) ? children : [children];
  let i = 0;
  const out: ReactNode[] = [];
  parts.forEach((p, pi) => {
    if (typeof p === 'string') {
      p.split(/(\s+)/).forEach((w, wi) => {
        if (!w.trim()) out.push(w);
        else out.push(<span key={`${pi}-${wi}`} className="sw" style={{ ['--i' as string]: i++ }}>{w}</span>);
      });
    } else {
      out.push(<span key={`${pi}-el`} className="sw" style={{ ['--i' as string]: i++ }}>{p}</span>);
    }
  });
  return <span className={`split ${className}`}>{out}</span>;
}

/** Soft moving colour blobs behind a section. */
export function Aurora() {
  return (
    <div className="aurora" aria-hidden="true">
      <span className="b1" />
      <span className="b2" />
      <span className="b3" />
      <span className="grid" />
    </div>
  );
}

/** An endless strip of phrases. */
export function Marquee({ items }: { items: Array<{ t: string; k: 'u' | 'm' | 'c' }> }) {
  const row = items.map((x, i) => (
    <span key={i} className={`mq-chip ${x.k}`}>
      {x.t}
    </span>
  ));
  return (
    <div className="marquee" aria-hidden="true">
      <div className="mq-track">
        {row}
        {row}
      </div>
    </div>
  );
}

/** The hero's live demo card: cycles through vague phrases and rolls the hours. */
const DEMO = [
  { q: '“nothing too fancy”', label: 'Look and feel', a: 4, b: 24 },
  { q: '“something for returns”', label: 'Returns', a: 1, b: 24 },
  { q: '“jaldi chahiye”', label: 'Launch date', a: 0, b: 0 },
  { q: '“around 40 products”', label: 'Products', a: 1, b: 12 },
  { q: '(not mentioned)', label: 'Ready builder or from scratch', a: 4, b: 45 },
];
export function HeroDemo() {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduce()) return;
    const t = setInterval(() => setI((x) => (x + 1) % DEMO.length), 2400);
    return () => clearInterval(t);
  }, []);
  const d = DEMO[i];
  const total = DEMO.slice(0, i + 1).reduce((s, x) => [s[0] + x.a, s[1] + x.b], [6, 6]);
  return (
    <div className="hero-demo tilt spot" aria-hidden="true">
      <div className="hd-top">
        <span className="hd-dot r" />
        <span className="hd-dot y" />
        <span className="hd-dot g" />
        <span className="hd-title">Reading the client’s message…</span>
      </div>
      <div className="hd-phrase" key={i}>
        <span className={`hd-tag ${d.q.startsWith('(') ? 'm' : 'u'}`}>{d.q.startsWith('(') ? 'not mentioned' : 'vague'}</span>
        <b>{d.q}</b>
        <small>{d.label}</small>
        {d.b > 0 ? (
          <span className="hd-hrs">
            {d.a}–{d.b} h
          </span>
        ) : (
          <span className="hd-hrs q">ask for a date</span>
        )}
      </div>
      <div className="hd-range">
        <small>This job could take</small>
        <strong>
          <CountUp value={total[0]} />–<CountUp value={total[1]} /> hours
        </strong>
        <div className="hd-bar">
          <span style={{ width: `${Math.min(100, (total[1] / 120) * 100)}%` }} />
        </div>
      </div>
    </div>
  );
}

/* ---------------- v4: Slotwise-style pieces ---------------- */

/** Scroll progress (0..1) of a tall section while its sticky child is pinned. */
export function useScrollProgress<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [p, setP] = useState(0);
  useEffect(() => {
    let raf = 0;
    const calc = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const span = Math.max(1, r.height - window.innerHeight);
      setP(reduce() ? 1 : Math.max(0, Math.min(1, -r.top / span)));
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(calc);
    };
    calc();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
      cancelAnimationFrame(raf);
    };
  }, []);
  return [ref, p] as const;
}

/** Each character rises on its own, like the Slotwise headline. */
export function SplitChars({ text, start = 0, className = '' }: { text: string; start?: number; className?: string }) {
  let i = start;
  return (
    <span className={`chars ${className}`} aria-hidden="true">
      {text.split(' ').map((w, wi) => (
        <span className="cw" key={wi}>
          {wi > 0 && <span className="sp">{' '}</span>}
          {w.split('').map((ch) => (
            <span className="ch" key={i} style={{ ['--i' as string]: i++ }}>
              {ch}
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}

/** The hero picture: an isometric board of hour blocks that fills from 4 to 40 and back. */
export function HourStack() {
  const [n, setN] = useState(4);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (reduce()) {
      setN(40);
      return;
    }
    let dir = 1;
    let hold = 0;
    const t = window.setInterval(() => {
      if (paused) return;
      setN((v) => {
        if (hold > 0) {
          hold--;
          return v;
        }
        const next = v + dir * 2;
        if (next >= 40) {
          dir = -1;
          hold = 14;
          return 40;
        }
        if (next <= 4) {
          dir = 1;
          hold = 10;
          return 4;
        }
        return next;
      });
    }, 110);
    return () => window.clearInterval(t);
  }, [paused]);
  const kinds = (i: number) => (i < 4 ? 'lime' : i % 7 === 3 ? 'teal' : i % 5 === 1 ? 'pink' : i % 3 === 0 ? 'lav' : 'lime');
  return (
    <div className="stack-wrap" aria-hidden="true" onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)}>
      <div className="iso">
        {Array.from({ length: 40 }, (_, i) => (
          <i key={i} className={`blk ${i < n ? `on ${kinds(i)}` : ''}`} style={{ ['--i' as string]: i }} />
        ))}
      </div>
      <div className={`stack-chip ${n >= 40 ? 'hot' : ''}`}>
        <span className="mono">{n}</span> hours
      </div>
      <span className="scanline" />
    </div>
  );
}
