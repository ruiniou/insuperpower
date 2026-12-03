/** 按词 Diff：人群名与占位符整体比较；改动超过一半时整段旧、整段新 */
import { POPS } from './shellModel';

export interface Seg { type: 'same' | 'del' | 'ins'; text: string }
const TOKEN = new RegExp([...Object.values(POPS), 'x+(?:\\.x+)?', "[A-Za-z0-9'’-]+", '[^\\sA-Za-z0-9]'].join('|'), 'g');
const words = (t: string[]) => t.join(' ').split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;

export function wordDiff(before: string, after: string): Seg[] {
  const a = [...before.matchAll(TOKEN)], b = [...after.matchAll(TOKEN)];
  const n = a.length, m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i][0] === b[j][0] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);

  const segs: Seg[] = [], removed: string[] = [], added: string[] = [];
  let i = 0, j = 0;
  /** 取原文中的切片，保留词间空格 */
  const slice = (s: string, t: RegExpMatchArray[], from: number, to: number) => s.slice(t[from].index!, t[to - 1].index! + t[to - 1][0].length);
  const gap = (s: string, t: RegExpMatchArray[], k: number) => (k > 0 && k < t.length ? s.slice(t[k - 1].index! + t[k - 1][0].length, t[k].index!) : '');
  const push = (type: Seg['type'], text: string, space: string) => { if (space && segs.length) segs.push({ type: 'same', text: space }); segs.push({ type, text }); };
  while (i < n || j < m) {
    if (i < n && j < m && a[i][0] === b[j][0]) { push('same', b[j][0], gap(after, b, j)); i++; j++; continue; }
    const i0 = i, j0 = j;
    while ((i < n || j < m) && !(i < n && j < m && a[i][0] === b[j][0])) { if (j >= m || (i < n && L[i + 1][j] >= L[i][j + 1])) i++; else j++; }
    if (i > i0) { const t = slice(before, a, i0, i); removed.push(t); push('del', t, j0 < m ? gap(after, b, j0) : gap(before, a, i0)); }
    if (j > j0) { const t = slice(after, b, j0, j); added.push(t); push('ins', t, i > i0 ? ' ' : gap(after, b, j0)); }
  }
  const ratio = Math.max(words(removed) / (words(a.map((x) => x[0])) || 1), words(added) / (words(b.map((x) => x[0])) || 1));
  if (ratio > 0.5) return [...(before ? [{ type: 'del', text: before } as Seg, { type: 'same', text: ' ' } as Seg] : []), { type: 'ins', text: after }];
  return segs;
}
