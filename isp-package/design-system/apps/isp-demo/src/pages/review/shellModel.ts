/** Review Shell 的 Mock 模型：一张 Shell 的行、列、脚注、标题与人群，以及由 SAP 要求推出的 Review points。均非真实数据 */
import { OUTPUTS, type TocOutput } from './tocMock';

export type PopKey = '' | 'FAS' | 'SS' | 'PKCS' | 'PKPS';
export const POPS: Record<Exclude<PopKey, ''>, string> = { FAS: 'Full Analysis Set', SS: 'Safety Analysis Set', PKCS: 'PK Concentration Set', PKPS: 'PK Parameter Set' };
export const popName = (p: PopKey) => (p ? POPS[p] : '');

export type Basis = 'req' | 'guess' | 'human' | 'unknown';
export const BASIS: Record<Basis, string> = { req: 'Required by source', guess: 'Assumed', human: 'Manual decision', unknown: 'Unknown' };
export type CellKind = 'stat' | 'cat' | 'none' | 'val';
export type Align = 'left' | 'center' | 'right';

export interface SRow {
  id: string;
  /** group 变量块标题；lv 块内的统计行或分类行；rec Listing 示例记录 */
  kind: 'group' | 'lv' | 'rec';
  of?: string;
  req?: string;
  label: string;
  condition?: string;
  basis: Basis;
  reason?: string;
  unknown?: string;
  cell?: CellKind;
  bold?: boolean;
  align?: Align;
  indent?: number;
  /** 默认占位的小数位增减 */
  dec?: number;
  /** 手改过的单元格值（按列 id），优先于默认占位 */
  vals?: Record<string, string>;
}
export interface SCol { id: string; label: string; kind: 'arm' | 'total' | 'field'; basis: Basis; reason?: string }
export type FootKind = 'display' | 'scientific';
export const FOOT_KINDS: Record<FootKind, string> = { display: 'Display note', scientific: 'Statistical definition' };
/** scope：'all' | 行 id | 列 id | 'cell:行id:列id[:成分序号]' */
export interface SFoot { id: string; text: string; scope: string; basis: Basis; reason?: string; kind?: FootKind }
export interface ShellDoc {
  kind: 'table' | 'listing';
  /** 标题主文案；与 TOC 共用 */
  title: string;
  /** 分析人群；与 TOC 共用，独立于标题文字 */
  pop: PopKey;
  popReason: string;
  /** 人群被改过且结果尚未核对时记原人群 */
  popFrom?: PopKey;
  rows: SRow[];
  cols: SCol[];
  foots: SFoot[];
}

// ---- SAP 对 14.1.3.1 的要求（P181） ----
export interface Req { id: string; name: string; shell: string; cont?: boolean; levels?: string[]; cond?: string; unk?: string }
export const REQ: Req[] = [
  { id: 'q1', name: 'Age', shell: 'Age (years)', cont: true },
  { id: 'q2', name: 'Sex', shell: 'Sex, n (%)', levels: ['Male', 'Female'] },
  { id: 'q3', name: 'Fertility potential', shell: 'Of childbearing potential, n (%)', levels: ['Yes', 'No'], cond: 'Females only' },
  { id: 'q4', name: 'Race', shell: 'Race, n (%)', unk: 'Category levels of race are not specified in the SAP' },
  { id: 'q5', name: 'Ethnicity', shell: 'Ethnicity, n (%)', unk: 'Category levels of ethnicity are not specified in the SAP' },
  { id: 'q6', name: 'Height', shell: 'Height (cm)', cont: true },
  { id: 'q7', name: 'Weight', shell: 'Weight (kg)', cont: true },
  { id: 'q8', name: 'BMI', shell: 'BMI', cont: true },
];
export const reqOf = (id?: string) => REQ.find((r) => r.id === id);
const STATS = ['n', 'Mean (SD)', 'Median', 'Min, Max'];
const STATPH: Record<string, string> = { 'n': 'xx', 'Mean (SD)': 'xx.x (xx.xx)', 'Median': 'xx.x', 'Min, Max': 'xx.x, xx.x' };
const STATMEAN: Record<string, string> = { 'n': 'Number of participants with data', 'Mean (SD)': 'Mean and standard deviation', 'Median': 'Median', 'Min, Max': 'Minimum and maximum' };
export const FMTS = ['n (%)', 'n', '%'] as const;
const FMTPH: Record<string, string> = { 'n (%)': 'xx (xx.x)', 'n': 'xx', '%': 'xx.x%' };
export const FMT_RE = /, (n \(%\)|n|%)$/;

export function makeGroup(q: string, nid: () => string = () => 'g-' + q): SRow[] {
  const r = reqOf(q)!, gid = nid();
  const out: SRow[] = [{ id: gid, kind: 'group', req: q, label: r.shell, condition: '', basis: 'req', bold: true }];
  if (r.cont) STATS.forEach((s, i) => out.push({ id: gid + '-l' + i, kind: 'lv', of: gid, label: s, basis: 'guess', cell: 'stat' }));
  else if (r.levels) r.levels.forEach((s, i) => out.push({ id: gid + '-l' + i, kind: 'lv', of: gid, label: s, basis: 'guess', cell: 'cat' }));
  else out.push({ id: gid + '-u', kind: 'lv', of: gid, label: 'Category levels TBD', basis: 'unknown', unknown: r.unk, cell: 'none' });
  return out;
}

const tableDoc = (): ShellDoc => ({
  kind: 'table', title: 'Summary of Demographics', pop: 'FAS', popReason: '',
  rows: ['q1', 'q2', 'q3', 'q4', 'q6', 'q7', 'q8'].flatMap((q) => makeGroup(q)),
  cols: [{ id: 'c1', label: 'Sequence 1', kind: 'arm', basis: 'req' }, { id: 'c2', label: 'Sequence 2', kind: 'arm', basis: 'req' }, { id: 'c3', label: 'Total', kind: 'total', basis: 'req' }],
  foots: [{ id: 'f1', text: 'N: number of participants in the Full Analysis Set. Percentages use N as the denominator.', scope: 'all', basis: 'guess' }],
});

const LCOLS: [string, string][] = [['l1', 'Screening No.'], ['l2', 'Randomization No.'], ['l3', 'Sequence group'], ['l4', 'Date of birth'], ['l5', 'Age (years)'], ['l6', 'Sex'], ['l7', 'Race']];
const REC = (id: string, v: string[]): SRow => ({ id, kind: 'rec', label: '', basis: 'guess', cell: 'val', vals: Object.fromEntries(LCOLS.map(([c], i) => [c, v[i]])) });
const listingDoc = (): ShellDoc => ({
  kind: 'listing', title: 'Listing of Demographics', pop: 'FAS', popReason: '',
  cols: LCOLS.map(([id, label]) => ({ id, label, kind: 'field', basis: 'req' })),
  rows: [
    REC('r1', ['S001', 'R001', 'Sequence 1', 'YYYY-MM-DD', 'xx', 'Male', 'xxxxxxxx']),
    REC('r2', ['S002', 'R002', 'Sequence 2', 'YYYY-MM-DD', 'xx', 'Female', 'xxxxxxxx']),
    REC('r3', ['S003', '', 'Sequence 1', 'YYYY-MM-DD', 'xx', 'Female', 'xxxxxxxx']),
  ],
  foots: [{ id: 'f1', text: 'Participants without a randomization number are shown with a blank Randomization No.', scope: 'all', basis: 'guess' }],
});

/** 本期有 Shell 稿的输出；其余输出在 Outline 可见，打开显示空态 */
export const SHELL_DOCS: Record<string, () => ShellDoc> = { i1: tableDoc, i3: listingDoc };
export const hasShell = (id: string) => id in SHELL_DOCS;

/** 整项规格的固定部分（统计方法、来源）；人群取当前稿，记录范围取 TOC */
export const SPEC: Record<string, { method: string; src: string[]; rules: string[] }> = {
  i1: { method: 'Descriptive statistics by sequence and in total. Continuous variables: n, Mean (SD), Median, Min, Max. Categorical variables: n (%).', src: ['P180', 'P181'], rules: ['§3 Analysis Sets (Table 7: definition of FAS)', '§4.1.1 General rules for descriptive statistics'] },
  i2: { method: 'Descriptive statistics by sequence and in total. Categorical variables: n (%).', src: ['P180', 'P182'], rules: ['§3 Analysis Sets (Table 7: definition of FAS)'] },
  i3: { method: 'Listed by participant. No statistics are calculated.', src: ['P180', 'P183'], rules: ['§3 Analysis Sets (Table 7: definition of FAS)'] },
  i4: { method: 'Listed by participant. No statistics are calculated.', src: ['P182', 'P183'], rules: ['§3 Analysis Sets (Table 7: definition of FAS)'] },
};

// ---- 标题 ----
/** 类型显示名称按 TOC 分区：Section 14 一律显示 Table，Section 16 显示 Listing，其余按实际类型 */
export const typeLabel = (no: string, type: TocOutput['type']) => (no.startsWith('14.') ? 'Table' : no.startsWith('16.') ? 'Listing' : type);
/** 第二行标题：题名（人群）；人群为空时连同括号省略 */
export const titleLine = (title: string, pop: PopKey) => (pop ? `${title} (${POPS[pop]})` : title);

// ---- 单元格 ----
const fmtOf = (label: string) => label.match(FMT_RE)?.[1] ?? null;
export function baseCell(r: SRow, rows: SRow[]): string {
  if (r.kind === 'group') return '';
  if (r.cell === 'stat') return STATPH[r.label] ?? 'xx';
  if (r.cell === 'none') return '—';
  if (r.cell === 'val') return '';
  const p = rows.find((x) => x.id === r.of);
  return FMTPH[(p && fmtOf(p.label)) || 'n (%)'];
}
/** 小数位：把 x.xx 这类占位的小数部分加减 d 位，减到 0 位时去掉小数点 */
export const withDec = (t: string, d: number) => (d ? t.replace(/x\.(x+)/g, (_m, xs: string) => { const n = xs.length + d; return n > 0 ? 'x.' + 'x'.repeat(n) : 'x'; }) : t);
/** 整数占位加一位小数（仅 +1 时用；手改值没有小数部分时） */
const addDec = (t: string) => (/x\.x/.test(t) ? withDec(t, 1) : t.replace(/x+(?![x.])/g, (m) => m + '.x'));
export const cellText = (r: SRow, c: SCol, rows: SRow[]) => r.vals?.[c.id] ?? withDec(baseCell(r, rows), r.dec ?? 0);
export const hasDecimals = (r: SRow, cols: SCol[], rows: SRow[]) => r.kind !== 'group' && cols.some((c) => /x\.x/.test(cellText(r, c, rows)));
export function stepDec(r: SRow, d: 1 | -1): SRow {
  const dec = Math.max(-1, Math.min(2, (r.dec ?? 0) + d));
  const vals = r.vals && Object.fromEntries(Object.entries(r.vals).map(([k, v]) => [k, d > 0 ? addDec(v) : withDec(v, -1)]));
  return { ...r, dec, ...(vals ? { vals } : {}) };
}

// ---- 行移动（同块内行；变量块整块移动） ----
export function moveRows(rows: SRow[], r: SRow, dir: 1 | -1): SRow[] | null {
  const idx = rows.indexOf(r);
  if (r.kind !== 'group') {
    const j = idx + dir;
    if (j < 0 || j >= rows.length || rows[j].of !== r.of || rows[j].kind !== r.kind) return null;
    const c = rows.slice(); c[idx] = rows[j]; c[j] = r; return c;
  }
  const endOf = (i: number) => { let e = i; rows.forEach((x, k) => { if (x.of === rows[i].id) e = k; }); return e; };
  const end = endOf(idx);
  if (dir < 0) {
    let k = -1; for (let t = idx - 1; t >= 0; t--) if (rows[t].kind === 'group') { k = t; break; }
    if (k < 0) return null;
    return [...rows.slice(0, k), ...rows.slice(idx, end + 1), ...rows.slice(k, idx), ...rows.slice(end + 1)];
  }
  const nx = end + 1; if (nx >= rows.length) return null;
  const ne = endOf(nx);
  return [...rows.slice(0, idx), ...rows.slice(nx, ne + 1), ...rows.slice(idx, end + 1), ...rows.slice(ne + 1)];
}

export const dispLabel = (r: SRow) => r.label + (r.condition ? ' (' + r.condition + ')' : '');

// ---- 脚注关联位置 ----
const VALUE_RE = /(x+(?:\.x+)?%?)/;
/** 单元格文字拆段：奇数下标是结果成分 */
export const cellParts = (r: SRow, c: SCol, rows: SRow[]) => cellText(r, c, rows).split(VALUE_RE);
function partNames(r: SRow, count: number, rows: SRow[]): string[] {
  const split = (t: string) => t.split(/[(),/]+/).map((x) => x.trim()).filter(Boolean);
  const own = split(r.label);
  if (own.length === count) return own;
  const fmt = rows.find((x) => x.id === r.of)?.label.match(FMT_RE)?.[1];
  const byFmt = fmt ? split(fmt) : [];
  return byFmt.length === count ? byFmt : Array.from({ length: count }, (_, i) => 'Value ' + (i + 1));
}
export function rowName(r: SRow, rows: SRow[]): string {
  if (r.kind === 'rec') return 'Record ' + (rows.filter((x) => x.kind === 'rec').indexOf(r) + 1);
  const g = r.kind === 'lv' ? rows.find((x) => x.id === r.of) : undefined;
  return g ? dispLabel(g) + ' › ' + dispLabel(r) : dispLabel(r);
}
/** 一个单元格可关联的位置：整格，含两个及以上结果成分时再列出各成分 */
export function cellScopes(r: SRow, c: SCol, rows: SRow[]) {
  const base = `cell:${r.id}:${c.id}`, name = `Cell: ${rowName(r, rows)} · ${c.label}`;
  const count = (cellParts(r, c, rows).length - 1) / 2;
  return [{ value: base, label: name }, ...(count > 1 ? partNames(r, count, rows).map((n, i) => ({ value: `${base}:${i}`, label: `${name} · ${n}` })) : [])];
}
/** 脚注指向的位置名；整份输出或目标已删除时为 undefined */
export function footTarget(doc: ShellDoc, scope: string): string | undefined {
  if (scope.startsWith('cell:')) {
    const [, rid, cid] = scope.split(':');
    const r = doc.rows.find((x) => x.id === rid), c = doc.cols.find((x) => x.id === cid);
    return r && c ? cellScopes(r, c, doc.rows).find((o) => o.value === scope)?.label : undefined;
  }
  const r = doc.rows.find((x) => x.id === scope);
  if (r) return rowName(r, doc.rows);
  return doc.cols.find((x) => x.id === scope)?.label;
}

// ---- Review points：由 Shell 与 SAP 要求的差异推出 ----
export type IssueFix = 'pop' | 'cond' | 'levels' | 'add' | 'results';
export interface Issue { id: string; kind: string; node: string; fix: IssueFix; text: string; refs: string[]; q?: string; cond?: string; rowId?: string; parent?: string }
export function issuesOf(doc: ShellDoc): Issue[] {
  const out: Issue[] = [];
  if (doc.popFrom !== undefined && doc.popFrom !== doc.pop) out.push({ id: 'results', kind: 'Results', node: 'title', fix: 'results', refs: ['P180'], text: `Analysis population changed from ${popName(doc.popFrom) || 'none'} to ${popName(doc.pop) || 'none'}; check the results that use it` });
  if (doc.pop !== 'FAS') out.push({ id: 'pop', kind: 'Population', node: 'title', fix: 'pop', refs: ['P180'], text: `SAP P180 says "Based on the FAS"; here it is ${doc.pop ? '"' + POPS[doc.pop] + '"' : 'not set'}` });
  if (doc.kind !== 'table') return out;
  const live = (q: string) => doc.rows.find((r) => r.kind === 'group' && r.req === q);
  REQ.forEach((q) => {
    const g = live(q.id);
    if (!g) out.push({ id: 'add-' + q.id, kind: 'Missing', node: 'ghost-' + q.id, fix: 'add', q: q.id, refs: ['P181'], text: `SAP P181 lists "${q.name}"; the Shell has no matching row` });
    else if (q.cond && g.condition !== q.cond) out.push({ id: 'cond-' + g.id, kind: 'Condition', node: g.id, fix: 'cond', q: q.id, cond: q.cond, refs: ['P181'], text: `SAP P181 says "(${q.cond})"; the "${q.name}" row does not keep the condition` });
  });
  doc.rows.forEach((r) => { if (r.basis === 'unknown') out.push({ id: 'unk-' + r.id, kind: 'Unknown', node: r.id, fix: 'levels', rowId: r.id, parent: r.of, refs: ['P181'], text: (r.unknown ?? 'Category levels are not specified') + '; needs to be decided' }); });
  return out;
}

/** 缺失变量块应插入的位置：排在 SAP 顺序中前一个已有变量块之后 */
export function insertAt(rows: SRow[], q: string): number {
  const idx = REQ.findIndex((r) => r.id === q);
  for (let k = idx - 1; k >= 0; k--) {
    const g = rows.find((x) => x.kind === 'group' && x.req === REQ[k].id);
    if (g) { let last = rows.indexOf(g); rows.forEach((x, i) => { if (x.of === g.id) last = i; }); return last + 1; }
  }
  return 0;
}

// ---- 选中对象的含义与依据 ----
export interface NodeInfo { kind: 'title' | 'col' | 'foot' | 'row' | 'ghost'; name: string; basis: Basis; meaning: string; refs: string[]; refNote: string; note: string; row?: SRow; col?: SCol; foot?: SFoot }
export function nodeInfo(doc: ShellDoc, id: string | null): NodeInfo | null {
  if (!id) return null;
  const { rows, cols, foots } = doc;
  if (id === 'title') return { kind: 'title', name: 'Title and analysis population', basis: doc.pop === 'FAS' ? 'req' : 'human', refs: ['P180'], refNote: '"Based on the FAS"',
    meaning: `Output title "${doc.title}"; analysis population: ${popName(doc.pop) || 'not set'}.`, note: doc.pop !== 'FAS' && doc.popReason ? 'Manual decision: ' + doc.popReason : '' };
  if (id.startsWith('ghost-')) { const q = reqOf(id.slice(6)); if (!q) return null; return { kind: 'ghost', name: q.name + ' (missing)', basis: 'req', refs: ['P181'], refNote: '"' + q.name + '"', meaning: `SAP requires a summary of "${q.name}"; the Shell has no matching row.`, note: '' }; }
  if (id.startsWith('col:')) {
    const c = cols.find((x) => 'col:' + x.id === id); if (!c) return null;
    const human = c.basis === 'human';
    const meaning = c.kind === 'field' ? `Listing field "${c.label}".` : c.kind === 'total' ? 'Total column combining all sequences; N is the total number of participants.' : `Results for "${c.label}"; N is the number of participants in this group.`;
    return { kind: 'col', col: c, name: 'Column: ' + c.label, basis: c.basis, refs: human ? [] : [doc.kind === 'listing' ? 'P183' : 'P180'], refNote: human ? '' : doc.kind === 'listing' ? '"participant demographics"' : '"by sequence and in total"', meaning, note: human ? 'Manual decision: ' + (c.reason ?? '—') : '' };
  }
  if (id.startsWith('foot:')) {
    const f = foots.find((x) => 'foot:' + x.id === id); if (!f) return null;
    const target = footTarget(doc, f.scope);
    return { kind: 'foot', foot: f, name: 'Footnote', basis: f.basis, refs: [], refNote: '', meaning: `${FOOT_KINDS[f.kind ?? 'display']}. ` + (target ? `Applies only to "${target}".` : 'Applies to the whole output.'),
      note: f.basis === 'guess' ? 'SAP does not specify the footnote text. This is the usual wording; please check it.' : f.basis === 'human' ? 'Manual decision: ' + (f.reason ?? '—') : '' };
  }
  const r = rows.find((x) => x.id === id);
  if (!r) return null;
  if (r.kind === 'rec') return { kind: 'row', row: r, name: 'Example record ' + (rows.filter((x) => x.kind === 'rec').indexOf(r) + 1), basis: 'guess', refs: ['P183'], refNote: '"presents participant demographics"',
    meaning: 'Dummy data that shows how a record looks. Editing it only changes the Shell example.', note: 'The records actually listed follow Inclusion & records returned in the Output spec.' };
  const par = rows.find((x) => x.id === r.of), q = reqOf(r.req ?? par?.req);
  let meaning: string, note = '';
  if (r.kind === 'group') meaning = `Summary of "${q ? q.name : r.label}"` + (r.condition ? '; applies when: ' + r.condition : '') + '.';
  else if (r.basis === 'unknown') meaning = 'Category levels are not decided yet; this is only a placeholder.';
  else if (r.cell === 'stat') meaning = STATMEAN[r.label] ?? 'Statistics for this row.';
  else meaning = 'Number and percentage of participants in this category (see footnote for the denominator).';
  if (r.basis === 'guess') note = r.cell === 'stat' ? 'SAP §4.2.3 lists variables but no statistics. The usual statistics for continuous variables are listed here; please check against the rules in §4.1.1.' : 'SAP does not list category levels. The usual levels are listed here; please check against the collected data.';
  if (r.basis === 'unknown') note = r.unknown ?? '';
  if (r.basis === 'human') note = 'Manual decision: ' + (r.reason ?? '—');
  return { kind: 'row', row: r, name: dispLabel(r), basis: r.basis, refs: q ? ['P181'] : [], refNote: q ? (r.kind === 'group' ? '"' + q.name + '"' : 'Belongs to variable "' + q.name + '"') : '', meaning, note };
}

export const outputOf = (id: string) => OUTPUTS.find((o) => o.id === id);
