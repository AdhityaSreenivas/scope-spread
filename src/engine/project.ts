// Everything around the review that a freelancer needs to run the project:
// their own hour estimates, how the range adds up, deliverables with "done when",
// client approval, and what changed since the original request.
// All of it reads the review; none of it can turn a guess into an agreed value.

import { ProjectType } from './effortTables';
import { Review } from './review';
import { BriefRow, buildBrief } from './brief';

/* ---------------- Your own hour estimates ---------------- */

/** Hours the freelancer typed over the starting estimates, for one project type. Keys are "dimension:reading". */
export interface HourEdits {
  base?: number;
  r: Record<string, { min: number; max: number }>;
}

const clampH = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(999, Math.round(n))) : 0);

/** A copy of the project type with the freelancer's hours in place of ours. Bad numbers are clamped; min never exceeds max. */
export function withHourEdits(type: ProjectType, edits?: HourEdits): ProjectType {
  if (!edits || (!Object.keys(edits.r ?? {}).length && edits.base === undefined)) return type;
  return {
    ...type,
    baseHours: edits.base !== undefined ? clampH(edits.base) : type.baseHours,
    dimensions: type.dimensions.map((d) => ({
      ...d,
      readings: d.readings.map((rd) => {
        const e = edits.r?.[`${d.id}:${rd.key}`];
        if (!e) return rd;
        const min = clampH(e.min);
        const max = Math.max(min, clampH(e.max));
        return { ...rd, min, max };
      }),
    })),
  };
}

export function editedCount(edits?: HourEdits): number {
  return Object.keys(edits?.r ?? {}).length + (edits?.base !== undefined ? 1 : 0);
}

/* ---------------- How the range adds up ---------------- */

export interface BreakdownRow {
  label: string;
  status: 'base' | 'agreed' | 'open';
  min: number;
  max: number;
  /** Share of the gap between smallest and biggest job that this row causes, 0 to 1. */
  share: number;
  detail: string;
}

export function breakdown(r: Review): BreakdownRow[] {
  const width = r.spread.max - r.spread.min;
  const rows: BreakdownRow[] = [
    { label: 'Setup every project needs', status: 'base', min: r.spread.base, max: r.spread.base, share: 0, detail: 'Fixed starting work' },
  ];
  for (const p of r.points) {
    if (p.dimension.kind !== 'hours') continue;
    const agreed = p.label === 'Confirmed' && !!p.reading;
    rows.push({
      label: p.dimension.label,
      status: agreed ? 'agreed' : 'open',
      min: p.hours.min,
      max: p.hours.max,
      share: width > 0 ? (p.hours.max - p.hours.min) / width : 0,
      detail: agreed ? p.reading!.label : `${p.dimension.readings.length} possible answers`,
    });
  }
  return rows;
}

/* ---------------- Deliverables ---------------- */

/** How the freelancer and the client will both know a deliverable is done. */
const ACCEPT: Record<string, string> = {
  platform: 'The store runs on the agreed platform and the client can sign in to its admin.',
  catalogue: 'Every product the client sent is listed with its price, photo and stock.',
  payments: 'A test order goes through with each agreed payment method.',
  returns: 'The agreed returns setup is live and one test return works.',
  shipping: 'Delivery charges show correctly at checkout for a test address.',
  pages: 'Each agreed page is live, linked from the menu and has its final text.',
  features: 'Each agreed feature works end to end in a test run with the client.',
  updates: 'The client knows who changes what after launch, with a short handover note.',
  platforms: 'The app installs and runs on each agreed platform.',
  accounts: 'A new user can sign up and sign in with the agreed method.',
  backend: 'Data is still there after the app is closed and opened again.',
  notifications: 'An agreed notification reaches a test phone.',
  admin: 'The client can add, change and remove content from the admin screen.',
  publishing: 'The app is live on the agreed store listing, or the client has the build files.',
  design: 'The client approves the look before building starts.',
  content: 'All text and photos are in place with no placeholder left.',
  domain: 'The site opens on the agreed domain over https.',
  revisions: 'The agreed change rounds are used, then the client signs off in writing.',
};

/** What a deliverable waits on. */
const NEEDS: Record<string, string[]> = {
  catalogue: ['content', 'platform'],
  payments: ['platform'],
  returns: ['payments'],
  shipping: ['platform'],
  pages: ['content', 'design'],
  features: ['pages'],
  accounts: ['platforms'],
  backend: ['accounts'],
  notifications: ['backend'],
  admin: ['backend'],
  publishing: ['platforms'],
  revisions: ['design'],
};

/** Readings where the client does the work or hands something over. */
function who(dimId: string, readingKey: string | undefined): string {
  if ((dimId === 'content' || dimId === 'catalogue') && readingKey === 'client') return 'Client supplies, you place it';
  if ((dimId === 'domain' && readingKey === 'have') || (dimId === 'publishing' && readingKey === 'client')) return 'Client gives access';
  if (dimId === 'design' || dimId === 'revisions') return 'You, client approves';
  return 'You';
}

export interface Deliverable {
  id: string;
  item: string;
  agreed: string | null; // the agreed reading or the client's words
  doneWhen: string;
  who: string;
  waitsOn: string[];
  due: string;
  status: 'Agreed' | 'Decision needed';
}

export function deliverables(r: Review): Deliverable[] {
  const launch = r.points.find((p) => p.dimId === 'launch');
  const due =
    launch && launch.label === 'Confirmed' ? (launch.note ? launch.note : launch.quote ? `“${launch.quote.text}”` : 'the agreed date') : 'To be confirmed';
  const labelOf = (id: string) => r.points.find((p) => p.dimId === id)?.dimension.label;
  return r.points
    .filter((p) => p.dimension.kind === 'hours')
    .map((p) => {
      const agreed = p.label === 'Confirmed' && p.reading ? p.reading.label : null;
      const q = r.questions.find((x) => x.dimId === p.dimId);
      return {
        id: p.dimId,
        item: p.dimension.label,
        agreed,
        doneWhen: agreed ? ACCEPT[p.dimId] ?? 'Shown to the client and accepted.' : `Agree this first${q ? ` (question ${q.number})` : ''}: ${p.dimension.question}`,
        who: who(p.dimId, p.reading?.key),
        waitsOn: (NEEDS[p.dimId] ?? []).map(labelOf).filter((x): x is string => !!x),
        due,
        status: agreed ? 'Agreed' : 'Decision needed',
      };
    });
}

/* ---------------- Approval and changes ---------------- */

export interface Approval {
  by: string;
  at: string; // ISO date
  rows: Array<{ field: string; value: string }>; // the brief as it stood when approved
}

export function approvalSnapshot(rows: BriefRow[], edits: Record<string, string>): Approval['rows'] {
  return rows.map((x) => ({ field: x.field, value: edits[x.field] ?? x.value }));
}

/** Brief lines that differ from the approved version. */
export function changedSinceApproval(approval: Approval, now: Approval['rows']): string[] {
  const out: string[] = [];
  for (const row of now) {
    const was = approval.rows.find((x) => x.field === row.field);
    if (!was) out.push(`${row.field}: added`);
    else if (was.value !== row.value) out.push(`${row.field}: “${was.value}” → “${row.value}”`);
  }
  return out;
}

export interface BriefChange {
  field: string;
  before: string;
  after: string;
  why: string;
}

/**
 * The brief from the original request compared with the brief now.
 * Each change says why: the client answered the link, the client told you, or you marked it vague.
 * Tried answers never appear, because the brief never reads them.
 */
export function changesSinceRequest(original: Review, now: Review): BriefChange[] {
  const before = buildBrief(original);
  const after = buildBrief(now);
  const out: BriefChange[] = [];
  for (const row of after) {
    const was = before.find((x) => x.field === row.field);
    if (!was || was.value === row.value) continue;
    const p = now.points.find((x) => x.dimension.briefField === row.field);
    const why =
      p?.source === 'client-answered'
        ? 'the client answered your question link'
        : p?.source === 'client-told-me'
          ? `the client told you${p.note ? ` (${p.note})` : ''}`
          : row.confirmed
            ? 'agreed'
            : 'you marked it as not settled';
    out.push({ field: row.field, before: was.value, after: row.value, why });
  }
  return out;
}

/* ---------------- Markdown ---------------- */

export function projectMarkdown(r: Review, opts: { approval?: Approval | null; changed?: string[]; changes?: BriefChange[] } = {}): string {
  const lines: string[] = ['', '## Deliverables', '', '| Deliverable | Done when | Who | Waits on | Due |', '|---|---|---|---|---|'];
  for (const d of deliverables(r)) {
    lines.push(`| ${d.item}${d.agreed ? `: ${d.agreed}` : ' (decision needed)'} | ${d.doneWhen.replace(/\|/g, '/')} | ${d.who} | ${d.waitsOn.join(', ') || 'Nothing'} | ${d.due.replace(/\|/g, '/')} |`);
  }
  if (opts.changes?.length) {
    lines.push('', '## What changed since the first request', '');
    for (const c of opts.changes) lines.push(`- ${c.field}: ${c.before} → ${c.after} (${c.why})`);
  }
  lines.push('', '## Approval', '');
  if (opts.approval) {
    lines.push(`Approved by ${opts.approval.by} on ${opts.approval.at.slice(0, 10)}.`);
    if (opts.changed?.length) lines.push('', 'Changed since approval:', ...opts.changed.map((c) => `- ${c}`));
  } else lines.push('Not approved yet.');
  return lines.join('\n');
}
