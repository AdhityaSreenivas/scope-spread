// The brief template reads only Confirmed points. Readings, the spread and
// anything unconfirmed never reach a brief value, so no guess can be shown as a fact.

import { Point, Review, pointerLabel } from './review';

export interface BriefRow {
  field: string;
  value: string;
  confirmed: boolean;
  source: string;
}

export function buildBrief(r: Review): BriefRow[] {
  const rows: BriefRow[] = [];
  rows.push({
    field: 'Project',
    value: r.project ? `${r.type.label} ("${r.project.text}")` : `${r.type.label} (type chosen by you)`,
    confirmed: !!r.project,
    source: r.project ? pointerLabel(r.project) : 'chosen by you',
  });
  for (const p of r.points) {
    rows.push(rowFor(p, r));
  }
  return rows;
}

function rowFor(p: Point, r: Review): BriefRow {
  const q = r.questions.find((x) => x.dimId === p.dimId);
  if (p.label === 'Confirmed' && p.reading) {
    const byClient = p.source === 'client-told-me' || p.source === 'client-answered';
    let value: string;
    if (p.dimension.kind === 'hours') value = byClient && p.note ? `${p.reading.label} (${p.note})` : p.reading.label;
    else if (byClient && p.note) value = p.note;
    else value = p.quote ? `"${p.quote.text}"` : p.reading.label;
    return {
      field: p.dimension.briefField,
      value,
      confirmed: true,
      source: p.source === 'client-answered' ? 'client answered' : p.source === 'client-told-me' ? 'client told me' : pointerLabel(p.quote),
    };
  }
  const said = p.quote ? ` (request says "${p.quote.text}")` : '';
  return {
    field: p.dimension.briefField,
    value: `To be confirmed${said}`,
    confirmed: false,
    source: q ? `question ${q.number}` : 'open',
  };
}

export function briefMarkdown(r: Review): string {
  const rows = buildBrief(r);
  const lines = [`# Project brief: ${r.type.label}`, '', '| Field | Value | Source |', '|---|---|---|'];
  for (const row of rows) lines.push(`| ${row.field} | ${row.value.replace(/\|/g, '/')} | ${row.source} |`);
  lines.push('', '## Deliverables checklist', '');
  for (const c of checklist(r)) lines.push(`- [ ] ${c.item} (${c.status})`);
  lines.push('', `Scope spread (estimate, not a quote): ${r.spread.min} to ${r.spread.max} hours.`);
  return lines.join('\n');
}

export function checklist(r: Review): Array<{ item: string; status: string }> {
  const out: Array<{ item: string; status: string }> = [];
  if (r.project) out.push({ item: r.type.label, status: 'Confirmed' });
  for (const p of r.points) {
    if (p.dimension.kind !== 'hours') continue;
    if (p.label === 'Confirmed' && p.reading) out.push({ item: `${p.dimension.briefField}: ${p.reading.label}`, status: p.source === 'client-told-me' ? 'Confirmed by you' : p.source === 'client-answered' ? 'Confirmed by client' : 'Confirmed' });
  }
  const open = r.points.filter((p) => p.label !== 'Confirmed').map((p) => p.dimension.briefField);
  if (open.length) out.push({ item: open.join(', '), status: 'To be confirmed' });
  return out;
}

export function questionsText(r: Review, max = 7): string {
  const lines = [
    'Thanks for the details. A few quick questions so I can give you the right price.',
    `You can reply like "1A, 2B${r.questions.some((q) => !q.options.length) ? ', 4: your answer' : ''}".`,
    '',
  ];
  const letters = 'ABCDEFG';
  for (const q of r.questions.slice(0, max)) {
    lines.push(`${q.number}. ${q.text}`);
    q.options.forEach((o, i) => lines.push(`   ${letters[i]}) ${o.label}`));
  }
  const more = r.questions.slice(max);
  if (more.length) {
    lines.push('', `More questions (optional): ${more.map((q) => q.text.replace(/\?.*$/, '').toLowerCase()).join('; ')}.`);
  }
  return lines.join('\n');
}
