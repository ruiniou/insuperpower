/** Review Shell 步的状态：按 Event 暂存在内存里（与 TOC 步一致，刷新即丢），每个输出一份稿件与撤销栈 */
import { onReviewReset } from '../../store/review';
import { emit } from '../../store/store';
import { applyOps, changeItems, revertOps, type ShellPatch } from './shellDiff';
import { SHELL_DOCS, hasShell, outputOf, type PopKey, type ShellDoc } from './shellModel';

export interface ShellHist {
  doc: ShellDoc;
  past: ShellDoc[];
  future: ShellDoc[];
  /** 正在逐字编辑时的起点；结束编辑时整次记一条撤销 */
  base: ShellDoc | null;
  /** 编辑开始前的确认状态，放弃编辑时恢复 */
  baseValid?: boolean;
  /** Confirm Content Scope：已确认的版本号；之后有修改即失效 */
  conf: { rev: number; valid: boolean };
  /** AI 改动待处理：base 为应用前稿件，applied 为应用后稿件 */
  pending?: { patch: ShellPatch; base: ShellDoc; applied: ShellDoc; conf: { rev: number; valid: boolean } } | null;
}
export type ShellLocate = { anchor: string; n: number };
export type ShellTab = 'points' | 'spec';
export interface ShellUi {
  sel: string;
  outlineOpen: boolean;
  /** split：依据面板上半区（Review points / 选中对象）的高度，下半区为 SAP 原文 */
  widths: { outline: number; rt: number; split: number };
  zoom: 0 | 1 | 2;
  tab: ShellTab;
  docs: Record<string, ShellHist>;
  /** Pending Changes 里点了某一项：画布滚过去 */
  locate?: ShellLocate | null;
}

const LIMIT = 30;
let snaps: Record<string, ShellUi> = {};
onReviewReset(() => { snaps = {}; });
const fresh = (): ShellUi => ({ sel: 'i1', outlineOpen: true, widths: { outline: 220, rt: 420, split: 360 }, zoom: 1, tab: 'points', docs: {} });
export const shellUi = (eid: string): ShellUi => (snaps[eid] ??= fresh());
export function patchShell(eid: string, p: Partial<ShellUi>) { Object.assign(shellUi(eid), p); emit(); }

export function hist(eid: string, id: string): ShellHist | null {
  if (!hasShell(id)) return null;
  const u = shellUi(eid);
  return (u.docs[id] ??= { doc: SHELL_DOCS[id](), past: [], future: [], base: null, conf: { rev: 0, valid: false } });
}
const touch = (h: ShellHist) => { h.conf = { ...h.conf, valid: false }; };

/** 一次完整修改：记一条撤销 */
export function commit(eid: string, id: string, doc: ShellDoc) {
  const h = hist(eid, id); if (!h) return;
  h.past = [...h.past, h.base ?? h.doc].slice(-LIMIT); h.base = null; h.doc = doc; h.future = []; touch(h); emit();
}
/** 输入过程中：只改稿件，不记撤销 */
export function live(eid: string, id: string, doc: ShellDoc) {
  const h = hist(eid, id); if (!h) return;
  if (!h.base) { h.base = h.doc; h.baseValid = h.conf.valid; }
  h.doc = doc; touch(h); emit();
}
/** 结束一次文字编辑：内容有变化才记一条撤销 */
export function endLive(eid: string, id: string) {
  const h = hist(eid, id); if (!h || !h.base) return;
  if (h.base !== h.doc) { h.past = [...h.past, h.base].slice(-LIMIT); h.future = []; }
  h.base = null; emit();
}
/** 放弃本次文字编辑：回到编辑前，不记撤销 */
export function cancelLive(eid: string, id: string) {
  const h = hist(eid, id); if (!h || !h.base) return;
  h.doc = h.base; h.base = null; h.conf = { ...h.conf, valid: !!h.baseValid }; emit();
}
export function undo(eid: string, id: string) {
  const h = hist(eid, id); if (!h) return;
  endLive(eid, id);
  if (!h.past.length) return;
  h.future = [...h.future, h.doc]; h.doc = h.past[h.past.length - 1]; h.past = h.past.slice(0, -1); touch(h); emit();
}
export function redo(eid: string, id: string) {
  const h = hist(eid, id); if (!h || !h.future.length) return;
  h.past = [...h.past, h.doc]; h.doc = h.future[h.future.length - 1]; h.future = h.future.slice(0, -1); touch(h); emit();
}
export function confirmScope(eid: string, id: string) {
  const h = hist(eid, id); if (!h) return;
  endLive(eid, id);
  // 确认即视为已核对受影响的结果：人群改动后的 "Results" 提示随之消除（不记撤销，不改变内容）
  if (h.doc.popFrom !== undefined) h.doc = { ...h.doc, popFrom: undefined };
  h.conf = { rev: h.conf.rev + 1, valid: true }; emit();
}

/** 当前仍带标记的改动列表；空数组表示没有待处理 */
export function pendingItems(h: ShellHist | null | undefined) {
  return h?.pending ? changeItems(h.doc, h.pending.base, h.pending.patch.ops) : [];
}
/** AI patch 到达：立即应用；旧的待处理改动视为已接受 */
export function applyPatch(eid: string, patch: ShellPatch) {
  const h = hist(eid, patch.outputId); if (!h) return;
  endLive(eid, patch.outputId);
  const base = h.doc, conf = h.conf, doc = applyOps(base, patch.ops);
  commit(eid, patch.outputId, doc);
  if (!patch.ops.some((o) => o.op === 'def' || o.op === 'format')) h.conf = conf;
  h.pending = { patch, base, applied: doc, conf }; emit();
}
export function acceptPatch(eid: string, id: string) {
  const h = hist(eid, id); if (!h) return;
  endLive(eid, id); h.pending = null; emit();
}
export function rejectPatch(eid: string, id: string) {
  const h = hist(eid, id); if (!h?.pending) return;
  endLive(eid, id);
  const { base, applied, conf, patch } = h.pending, untouched = h.doc === applied;
  commit(eid, id, untouched ? base : revertOps(h.doc, base, patch.ops));
  if (untouched) h.conf = conf;
  h.pending = null; emit();
}
export function locateChange(eid: string, anchor: string) { patchShell(eid, { locate: { anchor, n: (shellUi(eid).locate?.n ?? 0) + 1 } }); }

/** 输出的标题主文案与分析人群：TOC 与 Shell 读同一份。Shell 稿已打开过则以稿件为准，否则取 TOC 的初始值 */
export function outputDef(eid: string, id: string): { title: string; pop: PopKey } {
  const d = snaps[eid]?.docs[id]?.doc;
  if (d) return { title: d.title, pop: d.pop };
  const o = outputOf(id);
  return { title: o?.title ?? '', pop: (o?.pop ?? '') as PopKey };
}
/** 本期需要确认的输出（有 Shell 稿的）中尚未确认或确认已过期的 */
export const unconfirmed = (eid: string) => Object.keys(SHELL_DOCS).filter((id) => !snaps[eid]?.docs[id]?.conf.valid);
