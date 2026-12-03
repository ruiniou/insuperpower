import { useEffect, useRef, useState } from 'react';
import { EmptyState, IconButton, OutlineRow, PanelHead, Pane, Splitter, outlineMark } from '@wiz/react';
import { rvCommit } from '../../store/actions';
import { S } from '../../store/selectors';
import { useDb } from '../../store/store';
import { publishComments, submitComments } from '../../copilotBus';
import { CommentBar, CommentBubble, useCommentMode } from './CommentMode';
import { ReviewHeader, type LockSpec } from './ReviewHeader';
import { useReviewNav } from './nav';
import { SapReader } from './SapReader';
import { ShellBasisPanel } from './ShellBasisPanel';
import { ShellCanvas, type Ed } from './ShellCanvas';
import { issuesOf, outputOf, titleLine, typeLabel, type ShellDoc } from './shellModel';
import { cancelLive, commit, confirmScope, endLive, hist, live, outputDef, patchShell, redo, shellUi, undo, unconfirmed, pendingItems } from './shellStore';
import { CHAPTERS, OUTPUTS, SAP_FILE, SECTION } from './tocMock';
import './review.css';

const kindOf = (no: string) => (no.startsWith('16.') ? 'listing' : 'table');
let seq = 0;

/** Review 工作台的 Shell 步：Outline | Shell 画布 | 依据面板（Review points / Output spec / 选中对象）。内容为 Mock，稿件与撤销栈按 Event 暂存 */
export function ReviewShellPage({ eid }: { eid: string }) {
  useDb();
  const e = S.event(eid)!;
  const ui = shellUi(eid);
  const nav = useReviewNav();
  const outlineOpen = ui.outlineOpen && !nav?.copilotOpen;
  const st = e.flow.st.shell;
  const locked = st === 'locked';
  const readOnly = st !== 'review';
  const out = outputOf(ui.sel) ?? OUTPUTS[0];
  const h = hist(eid, out.id);

  const [sel, setSel] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [focusPara, setFocusPara] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [w, setW] = useState(ui.widths);
  const mid = useRef<HTMLDivElement>(null);
  const work = useRef<HTMLDivElement>(null);
  useEffect(() => { ui.widths = w; }, [w, ui]);
  /** 换输出时清掉选中与编辑 */
  useEffect(() => { setSel(null); setEditing(null); }, [out.id]);

  /** 原文定位：选中对象或点依据时，下方 SAP 原文滚到依据段落并持续高亮 */
  const focus = (p: string) => { setFocusPara(null); setTimeout(() => setFocusPara(p), 0); };
  const endEdit = () => { if (editing) { endLive(eid, out.id); setEditing(null); } };

  const ed: Ed | null = h && {
    out, h, doc: h.doc, issues: issuesOf(h.doc), readOnly, sel, editing,
    select: (id, refs) => { endEdit(); setSel(id); if (refs?.[0]) focus(refs[0]); },
    startEdit: (id) => { if (readOnly) return; endLive(eid, out.id); setSel(id.startsWith('cell:') ? id.split(':')[1] : id); setEditing(id); },
    endEdit,
    cancelEdit: () => { cancelLive(eid, out.id); setEditing(null); },
    commit: (doc: ShellDoc, next?: string | null, edit?: boolean) => {
      if (readOnly) return;
      commit(eid, out.id, doc);
      if (next !== undefined) setSel(next);
      setEditing(edit && next ? next : null);
    },
    live: (doc: ShellDoc) => { if (!readOnly) live(eid, out.id, doc); },
    newId: (p) => p + '-' + Date.now().toString(36) + '-' + ++seq,
  };
  // 撤销 / 重做后选中对象可能已不在稿中
  const pruneSel = () => { setEditing(null); setSel((cur) => { const d = hist(eid, out.id)?.doc; return d && cur && (cur === 'title' || cur.startsWith('ghost-') || d.rows.some((r) => r.id === cur) || d.cols.some((c) => 'col:' + c.id === cur) || d.foots.some((f) => 'foot:' + f.id === cur)) ? cur : null; }); };

  /** Lock 条件：每张有 Shell 稿的输出都已 Confirm 且确认未过期；Review points 不阻塞 */
  const todo = unconfirmed(eid).map((id) => outputOf(id)!.no);
  const reviewing = OUTPUTS.some((o) => pendingItems(ui.docs[o.id]).length > 0);
  const why = locked ? '' : reviewing ? 'Accept or reject the pending changes first.' : st === 'stale' ? 'This step needs an update first. Use Update on the Overview.'
    : todo.length ? `Confirm the scope of ${todo.join(' and ')} first.` : '';
  const lock: LockSpec = { why, locked, text: 'Locks the Shell and makes it read-only.', onConfirm: () => rvCommit(e, 'shell') };

  // Outline 行：已确认为完成；确认后又改过为待重新确认
  const markOf = (id: string) => {
    const c = ui.docs[id]?.conf;
    if (locked) return { done: true, warn: false };
    return { done: !!c?.valid, warn: false };
  };
  /** Outline 平铺全部输出（按 TOC 顺序）：Shell 阶段审的是输出本身，不按章节分组 */
  const items = CHAPTERS.flatMap((c) => c.live
    ? OUTPUTS.map((o) => { const d = outputDef(eid, o.id), m = markOf(o.id); return { key: o.id, no: o.no, title: titleLine(d.title, d.pop), ...m, id: o.id as string | null }; })
    : (c.items ?? []).map((it) => ({ key: it.no, no: it.no, title: it.title, done: false, warn: false, id: null as string | null })));

  /** 中间面板最小 440：变宽上限 = 当前宽 + 中间还能让出的宽度 */
  const resize = (which: 'outline' | 'rt', d: number) => setW((cur) => {
    const lim = which === 'outline' ? [180, 320] : [320, 560];
    const v = cur[which];
    const room = Math.max(0, (mid.current?.offsetWidth ?? 440) - 440);
    const next = d > 0 ? Math.min(v + d, Math.max(v, Math.min(lim[1], v + room))) : Math.max(lim[0], v + d);
    return next === v ? cur : { ...cur, [which]: next };
  });

  const outlineToggle = (
    <IconButton icon="ri-file-3-line" size="small" className="rv-hang-start"
      aria-label={outlineOpen ? 'Close Outline' : 'Open Outline'}
      aria-expanded={outlineOpen} aria-controls="shell-outline"
      onClick={() => {
        if (!outlineOpen) nav?.closeCopilot();
        patchShell(eid, { outlineOpen: !outlineOpen });
      }} />
  );
  const def = outputDef(eid, out.id);

  // ---- Comment 模式：进入时结束编辑、清掉选中，右侧回到页签视图 ----
  const cm = useCommentMode(work, out.id, () => { endEdit(); setSel(null); });
  const outLabel = `${typeLabel(out.no, out.type)} ${out.no}`;
  const { drafts, on: commenting } = cm;
  useEffect(() => {
    if (!commenting || !drafts.length) return;
    publishComments({
      request: { eventId: eid, step: 'shell', output: out.no, comments: drafts },
      outputLabel: outLabel,
      remove: cm.clear,
      finish: () => { cm.clear(); cm.close(); },
    });
    return () => publishComments(null);
  }, [commenting, drafts, eid, out.id, out.no, outLabel]);

  const sendComments = () => { nav?.openCopilot(); submitComments(); };

  return (
    <>
      <ReviewHeader e={e} step="shell" lock={lock} comment={{ on: cm.on, toggle: cm.toggle }} copilotDot={reviewing} />
      <div className={'rv-work' + (cm.on ? ' rv-cm' : '')} ref={work}>
        <Pane open={outlineOpen} width={w.outline} dragging={dragging}>
          <aside id="shell-outline" className="rv-ol" aria-label="Outline">
            <PanelHead title="Outline" actions={<IconButton icon="ri-close-line" size="small" className="rv-hang-end" aria-label="Close Outline" title="Close Outline" onClick={() => patchShell(eid, { outlineOpen: false })} />} />
            <div className="rv-ol__body is-flat">
              {items.map((x) => (
                <OutlineRow key={x.key} className="rv-ol__flat" kind={kindOf(x.no)} no={x.no} title={x.title} active={x.id === out.id} disabled={!x.id}
                  mark={outlineMark({ warn: x.warn, done: x.done })} markLabel="Confirmed"
                  onClick={() => x.id && patchShell(eid, { sel: x.id })} />
              ))}
            </div>
          </aside>
        </Pane>
        {outlineOpen && <Splitter size={0} value={w.outline} min={180} max={320} aria-label="Resize Outline" onResize={(d) => resize('outline', d)} onResizeStart={() => setDragging(true)} onResizeEnd={() => setDragging(false)} />}
        <div className="rv-sh-mid" ref={mid}>
          {ed
            ? <ShellCanvas ed={ed} zoom={ui.zoom} setZoom={(z) => patchShell(eid, { zoom: z })} leading={outlineToggle}
                onUndo={() => { undo(eid, out.id); pruneSel(); }} onRedo={() => { redo(eid, out.id); pruneSel(); }}
                onConfirm={() => { endEdit(); confirmScope(eid, out.id); }} commenting={cm.on} cm={cm.marks} locate={ui.locate} />
            : <section className="rv-sh" aria-label="Shell">
                <PanelHead leading={outlineToggle} />
                <div className="rv-pending"><EmptyState title="No Shell draft for this output" description="Select 14.1.3.1 or 16.2.3.1 in the Outline to review a draft." /></div>
              </section>}
          <CommentBar cm={cm} onSend={sendComments} />
        </div>
        <Splitter size={0} reverse value={w.rt} min={320} max={560} aria-label="Resize basis panel" onResize={(d) => resize('rt', d)} onResizeStart={() => setDragging(true)} onResizeEnd={() => setDragging(false)} />
        <div style={{ width: w.rt }} className="rv-sb-wrap">
          <ShellBasisPanel key={out.id} ed={ed} out={out} cm={cm.marks} pop={def.pop} tab={ui.tab} setTab={(t) => patchShell(eid, { tab: t })} onJump={focus}
            split={w.split} onSplit={(d) => setW((cur) => ({ ...cur, split: Math.max(160, Math.min(640, cur.split + d)) }))}
            onSplitStart={() => setDragging(true)} onSplitEnd={() => setDragging(false)}
            source={
              <section className="rv-src" aria-label="SAP source">
                <PanelHead icon="ri-file-text-line" title="SAP source" meta={`v1.0, §${SECTION.no}`} />
                <div className="rv-src__inset"><SapReader sel={out.id} cites={false} focusPara={focusPara} onPick={() => undefined} cm={cm.marks} /></div>
              </section>
            } />
        </div>
        <CommentBubble cm={cm} root={work} />
      </div>
    </>
  );
}
