import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { Button, IconButton, PanelHead, PopoverMenu, type PopoverMenuItem } from '@wiz/react';
import { cellText, dispLabel, popName, hasDecimals, moveRows, stepDec, titleLine, typeLabel, type Issue, type SCol, type SFoot, type SRow, type ShellDoc } from './shellModel';
import type { ShellHist } from './shellStore';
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
      {error && <span className="rv-fld__err" id="rv-fld-err" role="alert">{error}</span>}
    </span>
  );
}

/** 行、列手柄：悬停或选中时出现；打开菜单即选中该对象 */
function Handle({ label, items, onOpen }: { label: string; items: PopoverMenuItem[]; onOpen: () => void }) {
  return (
    <span className="rv-sh__handle" onClick={stop}>
      <PopoverMenu width={180} onOpenChange={(o) => o && onOpen()} trigger={<IconButton size="small" color="grey" icon="ri-more-2-fill" aria-label={label} title="Actions" />} items={items} />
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
}

/** Shell 画布：页头（确认状态、缩放、Confirm Content Scope）+ 编辑工具条 + 纸面 */
export function ShellCanvas({ ed, zoom, setZoom, leading, onUndo, onRedo, onConfirm }: Props) {
  const { doc, h, out, readOnly, sel, editing } = ed;
  const { rows, cols, foots } = doc;
  const listing = doc.kind === 'listing';
  const nIssue = ed.issues.length;
  const issueNodes = new Set(ed.issues.map((i) => i.node));
  const selRow = rows.find((r) => r.id === sel) ?? null;
  const canEdit = !readOnly;

  // ---- 确认状态 ----
  const { rev, valid } = h.conf;
  const confText = valid ? 'Confirmed version ' + rev : rev > 0 ? `Confirmed version ${rev} is outdated` : '';

  // ---- 工具条：作用于选中行 ----
  const fmtRow = (patch: Partial<SRow>) => { if (selRow) ed.commit({ ...doc, rows: rows.map((x) => (x.id === selRow.id ? { ...x, ...patch } : x)) }, selRow.id); };
  const noRow = !selRow || readOnly;
  const align = selRow?.align ?? 'center';
  const indent = selRow?.indent ?? 0;
  const noDec = noRow || !hasDecimals(selRow!, cols, rows);
  const dec = (d: 1 | -1) => { if (selRow) ed.commit({ ...doc, rows: rows.map((x) => (x.id === selRow.id ? stepDec(x, d) : x)) }, selRow.id); };
  const tb = (icon: string, label: string, onClick: () => void, disabled: boolean, on?: boolean) => (
    <IconButton key={label} size="small" icon={icon} aria-label={label} title={label} disabled={disabled} aria-pressed={on === undefined ? undefined : on} className={on ? 'is-on' : undefined} onClick={onClick} />
  );
  const toolbar = (
    <div className="rv-sh__tb" role="toolbar" aria-label="Shell editing tools">
      {tb('ri-arrow-go-back-line', 'Undo', onUndo, readOnly || (!h.past.length && !h.base))}
      {tb('ri-arrow-go-forward-line', 'Redo', onRedo, readOnly || !h.future.length)}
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
    </div>
  );

  // ---- 脚注编号：只给指定作用范围的脚注编号，标在对应行名或列头上 ----
  const scoped = foots.filter((f) => f.scope !== 'all' && (rows.some((r) => r.id === f.scope) || cols.some((c) => c.id === f.scope)));
  const markOf = (f: SFoot) => scoped.indexOf(f) + 1;
  const supOf = (id: string) => scoped.filter((f) => f.scope === id).map(markOf).join(',');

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
      { label: 'Move up', disabled: !up, onClick: () => up && ed.commit({ ...doc, rows: up }, r.id) },
      { label: 'Move down', disabled: !down, onClick: () => down && ed.commit({ ...doc, rows: down }, r.id) },
      { label: 'Insert row below', onClick: insert },
      { label: 'Duplicate row', onClick: dup },
      { label: r.kind === 'group' ? 'Delete block' : 'Delete row', danger: true, onClick: del },
    ];
  };
  const setCell = (r: SRow, c: SCol, v: string) => ed.live({ ...doc, rows: rows.map((x) => (x.id === r.id ? { ...x, vals: { ...x.vals, [c.id]: v } } : x)) });
  const setLabel = (r: SRow, v: string) => ed.live({ ...doc, rows: rows.map((x) => (x.id === r.id ? { ...x, label: v } : x)) });
  const pickRow = (r: SRow) => { if (sel !== r.id) ed.select(r.id, nodeRefs(r)); };
  const nodeRefs = (r: SRow) => (r.kind === 'rec' ? ['P183'] : r.req || rows.find((x) => x.id === r.of)?.req ? ['P181'] : []);

  // ---- 列 ----
  const colMenu = (c: SCol): PopoverMenuItem[] => {
    const at = cols.indexOf(c) + 1;
    const add = (nc: SCol) => ed.commit({ ...doc, cols: [...cols.slice(0, at), nc, ...cols.slice(at)] }, 'col:' + nc.id);
    return [
      { label: 'Insert column to the right', onClick: () => add({ id: ed.newId('c'), label: 'New column', kind: listing ? 'field' : 'arm', basis: 'human', reason: 'Manually added' }) },
      { label: 'Duplicate column', onClick: () => {
        const nc: SCol = { ...c, id: ed.newId('c'), label: c.label + ' (copy)', kind: c.kind === 'total' ? 'arm' : c.kind, basis: 'human', reason: 'Copied from ' + c.label };
        const copyVals = rows.map((r) => (r.vals && c.id in r.vals ? { ...r, vals: { ...r.vals, [nc.id]: r.vals[c.id] } } : r));
        ed.commit({ ...doc, cols: [...cols.slice(0, at), nc, ...cols.slice(at)], rows: copyVals }, 'col:' + nc.id);
      } },
      { label: 'Delete column', danger: true, disabled: cols.length <= 1, disabledReason: 'An output needs at least one column', onClick: () => ed.commit({ ...doc, cols: cols.filter((x) => x.id !== c.id), foots: foots.map((f) => (f.scope === c.id ? { ...f, scope: 'all' } : f)) }, null) },
    ];
  };

  const titleSel = sel === 'title';
  return (
    <section className="rv-sh" id="shell-main" aria-label="Shell">
      <PanelHead leading={leading} icon="ri-table-line" iconLabel="Shell" title={`${typeLabel(out.no, out.type)} ${out.no}`} meta={confText || undefined} toolbar={toolbar}
        actions={<>
          <span className="rv-sh__zoom">
            <IconButton size="medium" icon="ri-zoom-out-line" aria-label="Zoom out" title="Zoom out" disabled={zoom === 0} onClick={() => setZoom((zoom - 1) as 0 | 1)} />
            <span className="rv-sh__zv" aria-live="polite">{ZOOM[zoom]}</span>
            <IconButton size="medium" icon="ri-zoom-in-line" aria-label="Zoom in" title="Zoom in" disabled={zoom === 2} onClick={() => setZoom((zoom + 1) as 1 | 2)} />
          </span>
          {canEdit && !valid && <>
            {nIssue > 0 && <span className="rv-sh__left">{nIssue} review {nIssue === 1 ? 'point' : 'points'} left</span>}
            <Button variant={nIssue > 0 ? 'secondary' : 'primary'} leftIcon="ri-check-line" onClick={onConfirm}>Confirm Content Scope</Button>
          </>}
        </>} />
      <div className="rv-sh__desk" onClick={() => ed.select(null)}>
        <div className={'rv-paper is-z' + zoom + (listing ? ' is-listing' : '')} onClick={stop}>
          {/* 标题：类型与编号由 TOC 维护，只读；题名可改；人群独立维护，为空时连同括号省略 */}
          <div className={'rv-paper__tt rv-nd' + (titleSel ? ' is-sel' : '') + (issueNodes.has('title') ? ' is-issue' : '')}
            onClick={() => { if (titleSel && canEdit && editing !== 'title') ed.startEdit('title'); else ed.select('title', ['P180']); }}>
            <div title="Type and number are managed in the TOC">{typeLabel(out.no, out.type)} {out.no}</div>
            {editing === 'title'
              ? <div className="rv-paper__tedit"><Fld ed={ed} value={doc.title} label="Output title" required="Enter a title" onChange={(v) => ed.live({ ...doc, title: v })} />{doc.pop && <span>({popName(doc.pop)})</span>}</div>
              : <div>{titleLine(doc.title, doc.pop)}</div>}
          </div>

          <div className="rv-paper__hrow">
            {!listing && <span className="rv-paper__lb" />}
            {cols.map((c) => {
              const nid = 'col:' + c.id, on = sel === nid, ed1 = editing === nid, sup = supOf(c.id);
              return (
                <div key={c.id} className={'rv-paper__hc' + (on ? ' is-sel' : '')} onClick={() => { if (on && canEdit && !ed1) ed.startEdit(nid); else if (!on) ed.select(nid, c.basis === 'human' ? [] : [listing ? 'P183' : 'P180']); }}>
                  {canEdit && !ed1 && <Handle label={'Column actions for ' + c.label} items={colMenu(c)} onOpen={() => ed.select(nid)} />}
                  {ed1
                    ? <Fld ed={ed} value={c.label} label="Column title" required="Enter a column title" onChange={(v) => ed.live({ ...doc, cols: cols.map((x) => (x.id === c.id ? { ...x, label: v } : x)) })} />
                    : <span>{c.label}{sup && <sup>{sup}</sup>}{c.kind !== 'field' && <><br />(N=xx)</>}</span>}
                </div>
              );
            })}
          </div>

          {rows.map((r) => {
            const on = sel === r.id, labelEd = editing === r.id;
            const cls = ['rv-paper__row', r.kind === 'group' && 'is-group', r.bold && 'is-b', r.align && r.align !== 'center' && 'is-al-' + r.align[0], on && 'is-sel', issueNodes.has(r.id) && 'is-issue'].filter(Boolean).join(' ');
            const sup = supOf(r.id);
            return (
              <div key={r.id} id={'row-' + r.id} className={cls} onClick={() => pickRow(r)}>
                {canEdit && !(editing === r.id || editing?.startsWith(`cell:${r.id}:`)) && <Handle label={'Row actions for ' + (r.label || 'record')} items={rowMenu(r)} onOpen={() => ed.select(r.id)} />}
                {!listing && (
                  <span className="rv-paper__lb" style={{ paddingLeft: `calc(${r.kind === 'group' ? 0 : 1} * var(--rv-indent) + ${r.indent ?? 0} * var(--rv-indent))` }}
                    onClick={(e) => { if (on && canEdit && !labelEd) { stop(e); ed.startEdit(r.id); } }}>
                    {labelEd ? <Fld ed={ed} value={r.label} label="Row label" required="Enter a row label" onChange={(v) => setLabel(r, v)} /> : <>{dispLabel(r)}{sup && <sup>{sup}</sup>}</>}
                  </span>
                )}
                {cols.map((c) => {
                  if (r.kind === 'group') return <span key={c.id} className="rv-paper__ce" />;
                  const cid = `cell:${r.id}:${c.id}`, cellEd = editing === cid, t = cellText(r, c, rows);
                  return (
                    <span key={c.id} className="rv-paper__ce" onClick={(e) => { if (on && canEdit && !cellEd) { stop(e); ed.startEdit(cid); } }}>
                      {cellEd ? <Fld ed={ed} value={t} label={`Value of ${dispLabel(r) || 'record'}, ${c.label}`} onChange={(v) => setCell(r, c, v)} /> : t || ' '}
                    </span>
                  );
                })}
              </div>
            );
          })}

          <div className="rv-paper__fns">
            {foots.map((f) => {
              const nid = 'foot:' + f.id, on = sel === nid, fe = editing === nid, mk = markOf(f);
              return (
                <div key={f.id} className={'rv-paper__fn rv-nd' + (on ? ' is-sel' : '')} onClick={() => { if (on && canEdit && !fe) ed.startEdit(nid); else if (!on) ed.select(nid); }}>
                  {fe ? <Fld ed={ed} value={f.text} label="Footnote" required="Enter footnote text, or delete the footnote" onChange={(v) => ed.live({ ...doc, foots: foots.map((x) => (x.id === f.id ? { ...x, text: v } : x)) })} /> : <>{mk > 0 && mk + ') '}{f.text}</>}
                </div>
              );
            })}
            {canEdit && (
              <Button variant="link" size="small" leftIcon="ri-add-line" className="rv-paper__add" onClick={() => {
                const nf: SFoot = { id: ed.newId('f'), text: 'New footnote', scope: 'all', basis: 'human', reason: 'Manually added' };
                ed.commit({ ...doc, foots: [...foots, nf] }, 'foot:' + nf.id, true);
              }}>Footnote</Button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
