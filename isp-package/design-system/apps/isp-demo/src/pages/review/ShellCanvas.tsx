import { Fragment, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { Button, Dropdown, IconButton, PanelHead, PopoverMenu, ZoomControl, type PopoverMenuItem } from '@wiz/react';
import { cellParts, cellScopes, footTarget, rowName, FMTS, FMT_RE, cellText, dispLabel, popName, hasDecimals, moveRows, reqOf, stepDec, typeLabel, type Issue, type PopKey, type SCol, type SFoot, type SRow, type ShellDoc } from './shellModel';
import { ConditionPop, FootScopePop, PopulationPop } from './ShellDefPop';
import type { ShellHist, ShellLocate } from './shellStore';
import { wordDiff } from './wordDiff';
import { deletedBlocks, isMarked, type DeletedBlock, type ShellOp } from './shellDiff';
import { cmAttrs, type CmMarks } from './CommentMode';
import type { TocOutput } from './tocMock';

/** 编辑器上下文：页面持有，画布与右侧面板共用 */
export interface Ed {
  out: TocOutput;
  h: ShellHist;
  doc: ShellDoc;
  issues: Issue[];
  readOnly: boolean;
  sel: string | null;
  editing: string | null;
  select: (id: string | null, refs?: string[]) => void;
  startEdit: (id: string) => void;
  endEdit: () => void;
  /** 放弃本次编辑，恢复原值 */
  cancelEdit: () => void;
  commit: (doc: ShellDoc, sel?: string | null, edit?: boolean) => void;
  live: (doc: ShellDoc) => void;
  newId: (p: string) => string;
}

const stop = (e: MouseEvent) => e.stopPropagation();
/** 改字：按词标记，旧词删除线在前，新词蓝字下划线 */
export const DiffText = ({ before, after }: { before: string; after: string }) => <>{wordDiff(before, after).map((s, i) => (
  s.type === 'del' ? <del key={i} className="rv-diff-del">{s.text}</del> : s.type === 'ins' ? <ins key={i} className="rv-diff-ins">{s.text}</ins> : <Fragment key={i}>{s.text}</Fragment>
))}</>;
const ZOOM = ['90%', '100%', '115%'];

/** 原位编辑框：样式对齐 Input small（默认、Hover、Focus、Error），圆角 4。
 *  用自动增高的 textarea，与显示态同字体、同行高、同换行宽度；负外边距抵消内边距与边框，进入编辑时行高与文字位置不变。
 *  挂载即聚焦全选；Enter 完成，Esc 放弃；必填项为空时报错，失焦即恢复原值 */
function Fld({ value, label, required, onChange, ed }: { value: string; label: string; required?: string; onChange: (v: string) => void; ed: Ed }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);
  useLayoutEffect(() => { const el = ref.current; if (el) { el.style.height = '0px'; el.style.height = el.scrollHeight + 'px'; } }, [value]);
  const error = required && !value.trim() ? required : '';
  const finish = (cancel: boolean) => { if (done.current) return; done.current = true; if (cancel) ed.cancelEdit(); else ed.endEdit(); };
  const key = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter') { e.preventDefault(); if (!error) finish(false); }
    if (e.key === 'Escape') { e.preventDefault(); finish(true); }
  };
  return (
    <span className={'rv-fld' + (error ? ' is-error' : '')} onClick={stop}>
      <textarea ref={ref} rows={1} className="rv-fld__in" aria-label={label} aria-invalid={!!error || undefined} aria-describedby={error ? 'rv-fld-err' : undefined}
        value={value} onChange={(e) => onChange(e.target.value.replace(/\n/g, ' '))} onKeyDown={key} onBlur={() => finish(!!error)} />
      {error && <span className="rv-fld__err wiz-text-caption" id="rv-fld-err" role="alert">{error}</span>}
    </span>
  );
}

/** 行、列手柄（参考 Notion）：悬停行或列时出现在行左侧 / 列头顶边；点击即选中整行 / 整列（蓝框）并打开菜单 */
function Handle({ axis, label, items, on, onOpen }: { axis: 'row' | 'col'; label: string; items: PopoverMenuItem[]; on: boolean; onOpen: () => void }) {
  const [open, setOpen] = useState(false);
  const grip = (
    <button type="button" className={'rv-grip rv-grip--' + axis + (on || open ? ' is-on' : '')} aria-label={label}>
      <i className="ri-draggable" aria-hidden="true" />
    </button>
  );
  return (
    <span className={'rv-sh__handle rv-sh__handle--' + axis + (open ? ' is-open' : '')} onClick={stop}>
      <PopoverMenu portal width={200} open={open} onOpenChange={(o) => { setOpen(o); if (o) onOpen(); }} items={items}
        trigger={grip} />
    </span>
  );
}

interface Props {
  ed: Ed;
  zoom: 0 | 1 | 2;
  setZoom: (z: 0 | 1 | 2) => void;
  leading?: ReactNode;
  onUndo: () => void;
  onRedo: () => void;
  onConfirm: () => void;
  /** Comment 模式：工具条整体禁用，对象带锚点属性与序号 */
  commenting?: boolean;
  cm?: CmMarks;
  locate?: ShellLocate | null;
}

/** Shell 画布：页头（编号、确认状态、Confirm Scope）+ 编辑工具条（含缩放）+ 纸面 */
export function ShellCanvas({ ed, zoom, setZoom, leading, onUndo, onRedo, onConfirm, commenting = false, cm, locate }: Props) {
  const { doc, h, out, readOnly, sel, editing } = ed;
  const { rows, cols, foots } = doc;
  const listing = doc.kind === 'listing';
  const issueNodes = new Set(ed.issues.map((i) => i.node));
  const selRow = rows.find((r) => r.id === sel) ?? null;
  const canEdit = !readOnly;

  // ---- 改变科学含义（人群、行的适用条件）：对象触发的局部修改层；'pop' 或变量组行 id ----
  const [defOpen, setDefOpen] = useState<string | null>(null);
  const resultRows = rows.filter((r) => r.kind !== 'group').length;
  const applyPop = (p: PopKey) => { ed.commit({ ...doc, pop: p, popReason: '', popFrom: doc.popFrom ?? doc.pop }, 'title'); setDefOpen(null); };
  const applyCond = (r: SRow, c: string) => {
    const q = reqOf(r.req), match = !!q && (q.cond ?? '') === c;
    ed.commit({ ...doc, rows: rows.map((x) => (x.id === r.id ? { ...x, condition: c, basis: match ? 'req' : 'human', reason: match ? '' : 'Condition changed in the Shell' } : x)) }, r.id);
    setDefOpen(null);
  };
  const openDef = (id: string | null, sel?: string) => { if (id && sel) ed.select(sel); setDefOpen(id); };

  // ---- AI 改动标记 ----
  const pend = h.pending;
  const ops: ShellOp[] = pend ? pend.patch.ops.filter((o) => isMarked(doc, o)) : [];
  const textOp = (target: 'title' | 'row' | 'foot', id: string) => ops.find((o): o is Extract<ShellOp, { op: 'text' }> => o.op === 'text' && o.target === target && o.id === id);
  const popOp = ops.find((o): o is Extract<ShellOp, { op: 'def' }> => o.op === 'def');
  const blocks = pend ? deletedBlocks(doc, pend.base, pend.patch.ops) : [];
  const [openDel, setOpenDel] = useState<string[]>([]);
  useEffect(() => {
    if (!locate) return;
    if (locate.anchor.startsWith('del-')) setOpenDel((cur) => [...cur, locate.anchor.slice(4)]);
    const el = document.getElementById(locate.anchor);
    el?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    el?.classList.add('is-located');
    const t = window.setTimeout(() => el?.classList.remove('is-located'), 1600);
    return () => { window.clearTimeout(t); el?.classList.remove('is-located'); };
  }, [locate?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const deleted = (b: DeletedBlock) => {
    const key = b.rows[0].id, open = openDel.includes(key);
    return (
      <div key={'del-' + key} id={'del-' + key} className="rv-diff-fold">
        <button type="button" className="rv-diff-fold__head" aria-expanded={open} onClick={() => setOpenDel((c) => (open ? c.filter((x) => x !== key) : [...c, key]))}>
          <i className="ri-close-line" aria-hidden="true" /><span>Deleted content</span>
          <span className="rv-diff-fold__n">{b.rows.length} {b.rows.length > 1 ? 'rows' : 'row'}</span>
          <i className={open ? 'ri-arrow-up-s-line' : 'ri-arrow-down-s-line'} aria-hidden="true" />
        </button>
        {open && b.rows.map((r) => (
          <div key={r.id} className="rv-paper__row is-deleted">
            {!listing && <span className="rv-paper__lb" style={{ paddingLeft: r.kind === 'group' ? 0 : 'var(--rv-indent)' }}><del>{dispLabel(r)}</del></span>}
            {cols.map((c) => <span key={c.id} className="rv-paper__ce"><del>{cellText(r, c, pend!.base.rows)}</del></span>)}
          </div>
        ))}
      </div>
    );
  };

  // ---- 确认状态 ----
  const { rev, valid } = h.conf;
  const confText = valid ? 'Confirmed v' + rev : '';

  // ---- 工具条：作用于选中行 ----
  const fmtRow = (patch: Partial<SRow>) => { if (selRow) ed.commit({ ...doc, rows: rows.map((x) => (x.id === selRow.id ? { ...x, ...patch } : x)) }, selRow.id); };
  const tbOff = readOnly || commenting;
  const noRow = !selRow || tbOff;
  const align = selRow?.align ?? 'center';
  const indent = selRow?.indent ?? 0;
  const noDec = noRow || !hasDecimals(selRow!, cols, rows);
  const fmt = selRow?.kind === 'group' ? selRow.label.match(FMT_RE)?.[1] : undefined;
  const dec = (d: 1 | -1) => { if (selRow) ed.commit({ ...doc, rows: rows.map((x) => (x.id === selRow.id ? stepDec(x, d) : x)) }, selRow.id); };
  const tb = (icon: string, label: string, onClick: () => void, disabled: boolean, on?: boolean) => (
    <IconButton key={label} size="small" icon={icon} aria-label={label} title={label} disabled={disabled} aria-pressed={on === undefined ? undefined : on} className={on ? 'is-on' : undefined} onClick={onClick} />
  );
  const toolbar = (
    <div className="rv-sh__tb" role="toolbar" aria-label="Shell editing tools">
      {tb('ri-arrow-go-back-line', 'Undo', onUndo, tbOff || (!h.past.length && !h.base))}
      {tb('ri-arrow-go-forward-line', 'Redo', onRedo, tbOff || !h.future.length)}
      <span className="rv-sh__sep" aria-hidden="true" />
      {tb('ri-bold', 'Bold', () => fmtRow({ bold: !selRow?.bold }), noRow, !!selRow?.bold)}
      {tb('ri-align-left', 'Align left', () => fmtRow({ align: 'left' }), noRow, !!selRow && align === 'left')}
      {tb('ri-align-center', 'Align center', () => fmtRow({ align: 'center' }), noRow, !!selRow && align === 'center')}
      {tb('ri-align-right', 'Align right', () => fmtRow({ align: 'right' }), noRow, !!selRow && align === 'right')}
      <span className="rv-sh__sep" aria-hidden="true" />
      {tb('ri-indent-decrease', 'Decrease indent', () => fmtRow({ indent: Math.max(0, indent - 1) }), noRow || listing || indent <= 0)}
      {tb('ri-indent-increase', 'Increase indent', () => fmtRow({ indent: Math.min(3, indent + 1) }), noRow || listing || indent >= 3)}
      <span className="rv-sh__sep" aria-hidden="true" />
      {tb('rv-ic-dec rv-ic-dec--less', 'Decrease decimals', () => dec(-1), noDec || (selRow?.dec ?? 0) <= -1)}
      {tb('rv-ic-dec rv-ic-dec--more', 'Increase decimals', () => dec(1), noRow || listing || selRow?.kind === 'group' || (selRow?.dec ?? 0) >= 2)}
      <span className="rv-sh__sep" aria-hidden="true" />
      {/* 结果表达：选中分类变量块时可用（n (%) / n / %） */}
      <Dropdown size="small" width={120} label={fmt ?? FMTS[0]} disabled={!fmt || tbOff} aria-label="Result format"
        items={FMTS.map((m) => ({ label: m, selected: m === fmt, onClick: () => selRow && ed.commit({ ...doc, rows: rows.map((x) => (x.id === selRow.id ? { ...x, label: x.label.replace(FMT_RE, ', ' + m) } : x)) }, selRow.id) }))} />
    </div>
  );

  // ---- 脚注编号：只给指定作用范围的脚注编号，标在对应行名、列头、单元格或成分上 ----
  const scoped = foots.filter((f) => f.scope !== 'all' && footTarget(doc, f.scope));
  const markOf = (f: SFoot) => scoped.indexOf(f) + 1;
  const supOf = (id: string) => scoped.filter((f) => f.scope === id).map(markOf).join(',');
  /** 编号上标；选中对应脚注时高亮，指出它注的是哪里 */
  const supEl = (id: string) => { const t = supOf(id); return t ? <sup className={scoped.some((f) => f.scope === id && sel === 'foot:' + f.id) ? 'is-on' : undefined}>{t}</sup> : null; };
  /** 脚注可关联的位置；单元格项只列脚注当前所在的那一格，改挂别的格从那一格发起 */
  const scopeOptions = (cur: string) => {
    const [, rid, cid] = cur.startsWith('cell:') ? cur.split(':') : [];
    const cr = rows.find((r) => r.id === rid), cc = cols.find((x) => x.id === cid);
    return [{ value: 'all', label: 'Whole output' },
      ...rows.map((r) => ({ value: r.id, label: (r.kind === 'group' ? 'Block: ' : 'Row: ') + rowName(r, rows) })),
      ...cols.map((x) => ({ value: x.id, label: (listing ? 'Field: ' : 'Column: ') + x.label })),
      ...(cr && cc ? cellScopes(cr, cc, rows) : [])];
  };
  /** 从对象发起加注：新脚注直接关联到该对象并进入编辑 */
  const addFoot = (scope: string) => {
    const nf: SFoot = { id: ed.newId('f'), text: 'New footnote', scope, basis: 'human', reason: 'Manually added' };
    ed.commit({ ...doc, foots: [...foots, nf] }, 'foot:' + nf.id, true);
  };
  const footMenu = (f: SFoot): PopoverMenuItem[] => [
    { label: 'Scope and type', icon: 'ri-focus-3-line', onClick: () => openDef('foot:' + f.id, 'foot:' + f.id) },
    { label: 'Delete footnote', icon: 'ri-delete-bin-line', danger: true, onClick: () => ed.commit({ ...doc, foots: foots.filter((x) => x.id !== f.id) }, null) },
  ];

  // ---- 行 ----
  const rowMenu = (r: SRow): PopoverMenuItem[] => {
    const up = moveRows(rows, r, -1), down = moveRows(rows, r, 1), at = rows.indexOf(r) + 1;
    const insert = () => {
      const nr: SRow = listing
        ? { id: ed.newId('r'), kind: 'rec', label: '', basis: 'human', reason: 'Manually added', cell: 'val', vals: {} }
        : { id: ed.newId('n'), kind: 'lv', of: r.kind === 'group' ? r.id : r.of, label: 'New row', basis: 'human', reason: 'Manually added', cell: 'cat' };
      ed.commit({ ...doc, rows: [...rows.slice(0, at), nr, ...rows.slice(at)] }, nr.id, !listing);
    };
    const dup = () => {
      const cp: SRow = { ...r, id: ed.newId('n'), req: undefined, basis: r.basis === 'req' ? 'human' : r.basis, reason: r.basis === 'req' ? 'Copied from ' + r.label : r.reason, vals: r.vals && { ...r.vals } };
      if (r.kind === 'group') Object.assign(cp, { kind: 'lv', of: r.id, cell: 'cat', condition: '', bold: false });
      ed.commit({ ...doc, rows: [...rows.slice(0, at), cp, ...rows.slice(at)] }, cp.id);
    };
    const del = () => ed.commit({ ...doc, rows: r.kind === 'group' ? rows.filter((x) => x.id !== r.id && x.of !== r.id) : rows.filter((x) => x.id !== r.id) }, null);
    return [
      ...(r.kind === 'group' ? [{ label: r.condition ? 'Edit condition' : 'Add condition', icon: 'ri-filter-3-line', group: 'def', onClick: () => openDef(r.id, r.id) }] : []),
      { label: 'Add footnote', icon: 'ri-sticky-note-add-line', group: 'def', onClick: () => addFoot(r.id) },
      { label: 'Move up', icon: 'ri-arrow-up-s-line', disabled: !up, onClick: () => up && ed.commit({ ...doc, rows: up }, r.id) },
      { label: 'Move down', icon: 'ri-arrow-down-s-line', disabled: !down, onClick: () => down && ed.commit({ ...doc, rows: down }, r.id) },
      { label: 'Insert row below', icon: 'ri-insert-row-bottom', onClick: insert },
      { label: 'Duplicate row', icon: 'ri-file-copy-line', onClick: dup },
      { label: r.kind === 'group' ? 'Delete block' : 'Delete row', icon: 'ri-delete-bin-line', danger: true, onClick: del },
    ];
  };
  const setCell = (r: SRow, c: SCol, v: string) => ed.live({ ...doc, rows: rows.map((x) => (x.id === r.id ? { ...x, vals: { ...x.vals, [c.id]: v } } : x)) });
  /** 改行名；待定的占位行（如 "Category levels TBD"）被改名即视为人工已决定，变为普通分类行 */
  const setLabel = (r: SRow, v: string) => ed.live({ ...doc, rows: rows.map((x) => (x.id !== r.id ? x : x.basis === 'unknown'
    ? { ...x, label: v, basis: 'human', reason: 'Decided in the Shell', unknown: undefined, cell: 'cat' }
    : { ...x, label: v })) });
  const pickRow = (r: SRow) => { if (sel !== r.id) ed.select(r.id, nodeRefs(r)); };
  const nodeRefs = (r: SRow) => (r.kind === 'rec' ? ['P183'] : r.req || rows.find((x) => x.id === r.of)?.req ? ['P181'] : []);

  // ---- 列 ----
  const colMenu = (c: SCol): PopoverMenuItem[] => {
    const at = cols.indexOf(c) + 1;
    const add = (nc: SCol) => ed.commit({ ...doc, cols: [...cols.slice(0, at), nc, ...cols.slice(at)] }, 'col:' + nc.id);
    return [
      { label: 'Add footnote', icon: 'ri-sticky-note-add-line', group: 'def', onClick: () => addFoot(c.id) },
      { label: 'Insert column to the right', icon: 'ri-insert-column-right', onClick: () => add({ id: ed.newId('c'), label: 'New column', kind: listing ? 'field' : 'arm', basis: 'human', reason: 'Manually added' }) },
      { label: 'Duplicate column', icon: 'ri-file-copy-line', onClick: () => {
        const nc: SCol = { ...c, id: ed.newId('c'), label: c.label + ' (copy)', kind: c.kind === 'total' ? 'arm' : c.kind, basis: 'human', reason: 'Copied from ' + c.label };
        const copyVals = rows.map((r) => (r.vals && c.id in r.vals ? { ...r, vals: { ...r.vals, [nc.id]: r.vals[c.id] } } : r));
        ed.commit({ ...doc, cols: [...cols.slice(0, at), nc, ...cols.slice(at)], rows: copyVals }, 'col:' + nc.id);
      } },
      { label: 'Delete column', icon: 'ri-delete-bin-line', danger: true, disabled: cols.length <= 1, disabledReason: 'An output needs at least one column', onClick: () => ed.commit({ ...doc, cols: cols.filter((x) => x.id !== c.id), foots: foots.map((f) => (f.scope === c.id ? { ...f, scope: 'all' } : f)) }, null) },
    ];
  };

  const titleSel = sel === 'title';
  /** 行的锚点标签：分组行用自身名称；子行带上分组名；Listing 记录行用首个字段的值 */
  const rowLabel = (r: SRow) => {
    if (r.kind === 'rec') return 'Row › ' + (cols[0] ? cellText(r, cols[0], rows) : r.id);
    const g = r.kind === 'lv' ? rows.find((x) => x.id === r.of) : undefined;
    return g ? dispLabel(g) + ' › ' + dispLabel(r) : dispLabel(r);
  };

  /** 整行 / 整列选中框：按实际排版量出位置，叠在纸面上，不改变布局 */
  const paperRef = useRef<HTMLDivElement>(null);
  type Box = { top: number; left: number; width: number; height: number };
  const [frame, setFrame] = useState<Box | null>(null);
  /** Comment 模式：列以整列框表示（悬停、气泡打开、已添加意见），列头只作点选入口 */
  const [hoverCol, setHoverCol] = useState<string | null>(null);
  const cmCols = commenting ? cols.filter((c) => c.id === hoverCol || cm?.('column', c.id)).map((c) => c.id) : [];
  const [cmFrames, setCmFrames] = useState<{ id: string; box: Box }[]>([]);
  useLayoutEffect(() => {
    const paper = paperRef.current;
    const measure = () => {
      let next: typeof frame = null;
      const base = paper?.getBoundingClientRect();
      const box = (a: DOMRect, b: DOMRect) => ({ top: a.top - base!.top, left: a.left - base!.left, width: a.width, height: b.bottom - a.top });
      /** 整列：列头顶边到最后一行底边 */
      const colBox = (id: string): Box | null => {
        const hc = paper!.querySelector<HTMLElement>(`[data-col="${CSS.escape(id)}"]`);
        const rowsEl = paper!.querySelectorAll<HTMLElement>('.rv-paper__row'), last = rowsEl[rowsEl.length - 1] ?? hc;
        if (!hc || !last) return null;
        const h = hc.getBoundingClientRect();
        return { ...box(h, last.getBoundingClientRect()), left: h.left - base!.left, width: h.width };
      };
      const cmNext = paper ? cmCols.flatMap((id) => { const b = colBox(id); return b ? [{ id, box: b }] : []; }) : [];
      setCmFrames((cur) => (JSON.stringify(cur) === JSON.stringify(cmNext) ? cur : cmNext));
      if (paper && sel) {
        if (sel.startsWith('col:')) {
          next = colBox(sel.slice(4));
        } else {
          const row = paper.querySelector<HTMLElement>(`#row-${CSS.escape(sel)}`);
          if (row) { const r = row.getBoundingClientRect(); next = box(r, r); }
        }
      }
      setFrame((cur) => (JSON.stringify(cur) === JSON.stringify(next) ? cur : next));
    };
    measure();
    if (!paper || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(paper);
    return () => ro.disconnect();
  });
  return (
    <section className="rv-sh" id="shell-main" aria-label="Shell">
      <PanelHead leading={leading} meta={confText || undefined} toolbar={toolbar}
        actions={<>
          <ZoomControl size="medium" disabled={commenting} value={String(zoom)} onChange={(v) => setZoom(Number(v) as 0 | 1 | 2)}
        options={ZOOM.map((label, i) => ({ label, value: String(i) }))} />
          {canEdit && !valid && ops.length === 0 && (
            <Button variant="secondary" leftIcon="ri-check-line" onClick={onConfirm}>Confirm Scope</Button>
          )}
        </>} />
      <div className="rv-sh__desk" onClick={() => ed.select(null)}>
        <div ref={paperRef} className={'rv-paper is-z' + zoom + (listing ? ' is-listing' : '')} onClick={stop}>
          {frame && <div className="rv-paper__frame" aria-hidden="true" style={frame} />}
          {cmFrames.map((f) => { const m = cm?.('column', f.id); return <div key={f.id} className={'rv-cm-col' + (f.id === hoverCol ? ' is-hover' : '')} aria-hidden="true" data-cm-n={m?.n} data-cm-on={m?.on || undefined} style={f.box} />; })}
          {/* 标题：类型与编号由 TOC 维护，只读；题名可改；人群独立维护，为空时连同括号省略 */}
          <div id="shell-title" className={'rv-paper__tt rv-nd' + (titleSel ? ' is-sel' : '') + (issueNodes.has('title') ? ' is-issue' : '')} {...cmAttrs(cm, 'title', 'title', 'Title')}
            onClick={() => { if (titleSel && canEdit && editing !== 'title') ed.startEdit('title'); else ed.select('title', ['P180']); }}>
            <div title="Type and number are managed in the TOC">{typeLabel(out.no, out.type)} {out.no}</div>
            {editing === 'title'
              ? <div className="rv-paper__tedit"><Fld ed={ed} value={doc.title} label="Output title" required="Enter a title" onChange={(v) => ed.live({ ...doc, title: v })} />{doc.pop && <span>({popName(doc.pop)})</span>}</div>
              : <div>{textOp('title', 'title') ? <DiffText {...textOp('title', 'title')!} /> : doc.title}{(doc.pop || titleSel || defOpen === 'pop') && <>{' '}
                  {popOp && popOp.before && <><del className="rv-diff-del">({popName(popOp.before)})</del>{' '}</>}<span className={popOp ? 'rv-diff-ins' : undefined}>
                  <PopulationPop pop={doc.pop} outNo={out.no} results={resultRows} canEdit={canEdit} open={defOpen === 'pop'}
                    onOpenChange={(o) => openDef(o ? 'pop' : null, 'title')} onApply={applyPop} /></span>
                </>}</div>}
          </div>

          <div className="rv-paper__hrow">
            {!listing && <span className="rv-paper__lb" />}
            {cols.map((c) => {
              const nid = 'col:' + c.id, on = sel === nid, ed1 = editing === nid;
              return (
                <div key={c.id} data-col={c.id} {...cmAttrs(cm, 'column', c.id, 'Column › ' + c.label)} onMouseEnter={commenting ? () => setHoverCol(c.id) : undefined} onMouseLeave={commenting ? () => setHoverCol(null) : undefined} className={'rv-paper__hc' + (on ? ' is-sel' : '')} onClick={() => { if (on && canEdit && !ed1) ed.startEdit(nid); else if (!on) ed.select(nid, c.basis === 'human' ? [] : [listing ? 'P183' : 'P180']); }}>
                  {canEdit && !ed1 && <Handle axis="col" label={'Column actions for ' + c.label} items={colMenu(c)} on={on} onOpen={() => ed.select(nid)} />}
                  {ed1
                    ? <Fld ed={ed} value={c.label} label="Column title" required="Enter a column title" onChange={(v) => ed.live({ ...doc, cols: cols.map((x) => (x.id === c.id ? { ...x, label: v } : x)) })} />
                    : <span>{c.label}{supEl(c.id)}{c.kind !== 'field' && <><br />(N=xx)</>}</span>}
                </div>
              );
            })}
          </div>

          {blocks.filter((b) => b.afterId === null).map(deleted)}
          {rows.map((r) => {
            const added = ops.some((o) => o.op === 'addRow' && o.row.id === r.id);
            const fmtOp = ops.find((o): o is Extract<ShellOp, { op: 'format' }> => o.op === 'format' && o.id === r.id);
            const labelOp = textOp('row', r.id);
            const on = sel === r.id, labelEd = editing === r.id;
            const cls = ['rv-paper__row', r.kind === 'group' && 'is-group', r.bold && 'is-b', r.align && r.align !== 'center' && 'is-al-' + r.align[0], on && 'is-sel', added && 'is-added', issueNodes.has(r.id) && 'is-issue'].filter(Boolean).join(' ');
            return (
              <Fragment key={r.id}>
              <div id={'row-' + r.id} className={cls} {...cmAttrs(cm, 'row', r.id, rowLabel(r))} onClick={() => pickRow(r)}>
                {canEdit && !(editing === r.id || editing?.startsWith(`cell:${r.id}:`)) && <Handle axis="row" label={'Row actions for ' + (r.label || 'record')} items={rowMenu(r)} on={on} onOpen={() => ed.select(r.id)} />}
                {!listing && (
                  <span className="rv-paper__lb" style={{ paddingLeft: `calc(${r.kind === 'group' ? 0 : 1} * var(--rv-indent) + ${r.indent ?? 0} * var(--rv-indent))` }}
                    onClick={(e) => { if (on && canEdit && !labelEd) { stop(e); ed.startEdit(r.id); } }}>
                    {labelEd ? <Fld ed={ed} value={r.label} label="Row label" required="Enter a row label" onChange={(v) => setLabel(r, v)} />
                      : r.kind === 'group'
                        ? <>{r.label}{(r.condition || defOpen === r.id) && ' '}<ConditionPop cond={r.condition ?? ''} sapCond={reqOf(r.req)?.cond} rowLabel={r.label} outNo={out.no} canEdit={canEdit}
                            subRows={rows.filter((x) => x.of === r.id).length} open={defOpen === r.id} onOpenChange={(o) => openDef(o ? r.id : null, r.id)} onApply={(c) => applyCond(r, c)} />{supEl(r.id)}</>
                        : <>{labelOp ? <DiffText before={labelOp.before} after={dispLabel(r)} /> : dispLabel(r)}{supEl(r.id)}</>}
                  </span>
                )}
                {cols.map((c) => {
                  if (r.kind === 'group') return <span key={c.id} className="rv-paper__ce" />;
                  const cid = `cell:${r.id}:${c.id}`, cellEd = editing === cid, t = cellText(r, c, rows);
                  return (
                    <span key={c.id} className={'rv-paper__ce' + (fmtOp ? ' is-reformatted' : '')} title={fmtOp ? `Decimals ${fmtOp.before} → ${fmtOp.after}` : undefined} onClick={(e) => { if (on && canEdit && !cellEd) { stop(e); ed.startEdit(cid); } }}>
                      {cellEd ? <Fld ed={ed} value={t} label={`Value of ${dispLabel(r) || 'record'}, ${c.label}`} onChange={(v) => setCell(r, c, v)} />
                        : <>{t ? cellParts(r, c, rows).map((p, i) => <Fragment key={i}>{p}{i % 2 === 1 && supEl(`${cid}:${(i - 1) / 2}`)}</Fragment>) : ' '}{supEl(cid)}</>}
                      {canEdit && !cellEd && (
                        <button type="button" className="rv-paper__cefn" aria-label={`Add footnote to ${rowName(r, rows)}, ${c.label}`} title="Add footnote" onClick={(e) => { stop(e); addFoot(cid); }}>
                          <i className="ri-sticky-note-add-line" aria-hidden="true" />
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>
              {blocks.filter((b) => b.afterId === r.id).map(deleted)}
              </Fragment>
            );
          })}

          <div className="rv-paper__fns">
            {foots.map((f) => {
              const nid = 'foot:' + f.id, on = sel === nid, fe = editing === nid, mk = markOf(f);
              return (
                <div key={f.id} id={'fn-' + f.id} {...cmAttrs(cm, 'footnote', f.id, 'Footnote › ' + f.text)} className={'rv-paper__fn rv-nd' + (on ? ' is-sel' : '')} onClick={() => { if (on && canEdit && !fe) ed.startEdit(nid); else if (!on) ed.select(nid); }}>
                  {canEdit && !fe && <Handle axis="row" label="Footnote actions" items={footMenu(f)} on={on} onOpen={() => ed.select(nid)} />}
                  {canEdit && <FootScopePop scope={footTarget(doc, f.scope) ? f.scope : 'all'} kind={f.kind ?? 'display'} options={scopeOptions(f.scope)} outNo={out.no} open={defOpen === nid}
                    onOpenChange={(o) => openDef(o ? nid : null, nid)} onApply={(scope, kind) => { ed.commit({ ...doc, foots: foots.map((x) => (x.id === f.id ? { ...x, scope, kind } : x)) }, nid); setDefOpen(null); }} />}
                  {fe ? <Fld ed={ed} value={f.text} label="Footnote" required="Enter footnote text, or delete the footnote" onChange={(v) => ed.live({ ...doc, foots: foots.map((x) => (x.id === f.id ? { ...x, text: v } : x)) })} /> : <>{mk > 0 && mk + ') '}{textOp('foot', f.id) ? <DiffText {...textOp('foot', f.id)!} /> : f.text}</>}
                </div>
              );
            })}
            {canEdit && (
              <Button variant="link" size="small" leftIcon="ri-add-line" className="rv-paper__add" onClick={() => addFoot('all')}>Footnote</Button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
