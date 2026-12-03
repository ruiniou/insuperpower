/** AI 修改的 Diff（handoff 22）：patch 的应用、撤销、列表文案与 Mock。标记是否还在由稿件现值推出：人工改过或 Undo 后自然消失 */
import { POPS, dispLabel, popName, stepDec, type PopKey, type SRow, type ShellDoc } from './shellModel';

export type ShellOp =
  | { op: 'text'; target: 'title' | 'row' | 'foot'; id: string; before: string; after: string }
  | { op: 'addRow'; row: SRow; afterId: string }
  | { op: 'delRow'; id: string }
  | { op: 'format'; id: string; field: 'decimals'; before: string; after: string }
  | { op: 'def'; field: 'pop'; before: PopKey; after: PopKey };
export interface ShellPatch { id: string; outputId: string; source: 'copilot'; ops: ShellOp[] }

const textOf = (d: ShellDoc, o: Extract<ShellOp, { op: 'text' }>) =>
  o.target === 'title' ? d.title : o.target === 'row' ? d.rows.find((r) => r.id === o.id)?.label : d.foots.find((f) => f.id === o.id)?.text;
const setText = (d: ShellDoc, o: Extract<ShellOp, { op: 'text' }>, v: string): ShellDoc =>
  o.target === 'title' ? { ...d, title: v }
    : o.target === 'row' ? { ...d, rows: d.rows.map((r) => (r.id === o.id ? { ...r, label: v } : r)) }
      : { ...d, foots: d.foots.map((f) => (f.id === o.id ? { ...f, text: v } : f)) };
const setDec = (d: ShellDoc, id: string, n: number): ShellDoc => ({
  ...d, rows: d.rows.map((r) => { let x = r; if (r.id === id) while ((x.dec ?? 0) !== n) x = stepDec(x, n > (x.dec ?? 0) ? 1 : -1); return x; }),
});
const insertRow = (rows: SRow[], row: SRow, at: number) => [...rows.slice(0, at), row, ...rows.slice(at)];

export function applyOps(doc: ShellDoc, ops: ShellOp[]): ShellDoc {
  return ops.reduce((d, o) => {
    if (o.op === 'text') return setText(d, o, o.after);
    if (o.op === 'addRow') return { ...d, rows: insertRow(d.rows, o.row, d.rows.findIndex((r) => r.id === o.afterId) + 1) };
    if (o.op === 'delRow') return { ...d, rows: d.rows.filter((r) => r.id !== o.id) };
    if (o.op === 'format') return setDec(d, o.id, Number(o.after));
    return { ...d, pop: o.after, popReason: '', popFrom: d.popFrom ?? d.pop };
  }, doc);
}

/** 这条改动现在是否仍是 AI 的结果 */
export function isMarked(doc: ShellDoc, o: ShellOp): boolean {
  if (o.op === 'text') return textOf(doc, o) === o.after;
  if (o.op === 'addRow') return doc.rows.includes(o.row);
  if (o.op === 'delRow') return !doc.rows.some((r) => r.id === o.id);
  if (o.op === 'format') { const r = doc.rows.find((x) => x.id === o.id); return !!r && String(r.dec ?? 0) === o.after; }
  return doc.pop === o.after;
}

/** 只撤掉仍带标记的改动，手改内容保留；base 为应用前的稿件 */
export function revertOps(doc: ShellDoc, base: ShellDoc, ops: ShellOp[]): ShellDoc {
  return ops.filter((o) => isMarked(doc, o)).reduce((d, o) => {
    if (o.op === 'text') return setText(d, o, o.before);
    if (o.op === 'addRow') return { ...d, rows: d.rows.filter((r) => r.id !== o.row.id) };
    if (o.op === 'format') return setDec(d, o.id, Number(o.before));
    if (o.op === 'def') return { ...d, pop: base.pop, popReason: base.popReason, popFrom: base.popFrom };
    const i = base.rows.findIndex((r) => r.id === o.id);
    const prev = base.rows.slice(0, i).reverse().find((r) => d.rows.some((x) => x.id === r.id));
    return { ...d, rows: insertRow(d.rows, base.rows[i], prev ? d.rows.findIndex((r) => r.id === prev.id) + 1 : 0) };
  }, doc);
}

export interface DeletedBlock { rows: SRow[]; afterId: string | null }
/** 连续删除的行合并为一块，挂在它前面仍存在的行之后 */
export function deletedBlocks(doc: ShellDoc, base: ShellDoc, ops: ShellOp[]): DeletedBlock[] {
  const gone = new Set(ops.flatMap((o) => (o.op === 'delRow' && isMarked(doc, o) ? [o.id] : [])));
  const out: DeletedBlock[] = [];
  let last: string | null = null, open: DeletedBlock | null = null;
  base.rows.forEach((r) => {
    if (gone.has(r.id)) { if (!open) out.push((open = { rows: [], afterId: last })); open.rows.push(r); return; }
    open = null;
    if (doc.rows.some((x) => x.id === r.id)) last = r.id;
  });
  return out;
}

export interface ChangeItem { label: string; icon: string; /** 画布上要定位的元素 id */ anchor: string }
/** Pending Changes 列表：def 排第一；连续删除行合并为一项 */
export function changeItems(doc: ShellDoc, base: ShellDoc, ops: ShellOp[]): ChangeItem[] {
  const icon = 'ri-table-line';
  const rowName = (d: ShellDoc, id: string) => {
    const r = d.rows.find((x) => x.id === id);
    if (!r) return id;
    const g = d.rows.find((x) => x.id === r.of);
    return g ? `${dispLabel(g)} › ${r.label}` : dispLabel(r);
  };
  const live = ops.filter((o) => isMarked(doc, o));
  const items: ChangeItem[] = live.flatMap((o): ChangeItem[] => {
    if (o.op === 'def') return [{ label: `Population › ${popName(o.before)} to ${POPS[o.after as Exclude<PopKey, ''>]}, confirmation reset`, icon: 'ri-error-warning-line', anchor: 'shell-title' }];
    if (o.op === 'text') return [{ label: o.target === 'title' ? 'Title' : o.target === 'foot' ? 'Footnote' : `Row › ${o.after}`, icon, anchor: o.target === 'title' ? 'shell-title' : (o.target === 'foot' ? 'fn-' : 'row-') + o.id }];
    if (o.op === 'addRow') return [{ label: `Row › ${rowName(doc, o.row.id)} (added)`, icon, anchor: 'row-' + o.row.id }];
    if (o.op === 'format') return [{ label: `${rowName(doc, o.id)} › Decimals ${o.before} to ${o.after}`, icon, anchor: 'row-' + o.id }];
    return [];
  });
  deletedBlocks(doc, base, ops).forEach((b) => items.push({ label: `${b.rows.length} ${b.rows.length > 1 ? 'rows' : 'row'} deleted`, icon, anchor: 'del-' + b.rows[0].id }));
  return items.sort((a, b) => Number(b.icon === 'ri-error-warning-line') - Number(a.icon === 'ri-error-warning-line'));
}

/** Mock：只给 14.1.3.1 一份固定改动；对象已被用户删改而对不上的条目跳过 */
export function mockPatch(outputId: string, doc: ShellDoc): ShellPatch | null {
  if (outputId !== 'i1') return null;
  const has = (id: string) => doc.rows.some((r) => r.id === id);
  const ops: ShellOp[] = [];
  if (doc.pop !== 'SS') ops.push({ op: 'def', field: 'pop', before: doc.pop, after: 'SS' });
  const title = 'Summary of Demographics and Baseline Characteristics';
  if (doc.title !== title) ops.push({ op: 'text', target: 'title', id: 'title', before: doc.title, after: title });
  const f = doc.foots.find((x) => x.id === 'f1'), ft = 'N: number of participants in the Safety Analysis Set. Percentages use N as the denominator.';
  if (f && f.text !== ft) ops.push({ op: 'text', target: 'foot', id: 'f1', before: f.text, after: ft });
  if (has('g-q2-l1') && !has('ai-missing')) ops.push({ op: 'addRow', afterId: 'g-q2-l1', row: { id: 'ai-missing', kind: 'lv', of: 'g-q2', label: 'Missing', basis: 'guess', cell: 'cat' } });
  ['g-q8-l2', 'g-q8-l3'].filter(has).forEach((id) => ops.push({ op: 'delRow', id }));
  const m = doc.rows.find((r) => r.id === 'g-q1-l1');
  if (m && (m.dec ?? 0) < 1) ops.push({ op: 'format', id: m.id, field: 'decimals', before: String(m.dec ?? 0), after: String((m.dec ?? 0) + 1) });
  return ops.length ? { id: 'p-' + Date.now(), outputId, source: 'copilot', ops } : null;
}
