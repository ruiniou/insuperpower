import { useState, type ReactNode } from 'react';
import { Button, EmptyState, IconButton, Input, KeyValueRow, PanelHead, Splitter, Tabs } from '@wiz/react';
import { DiffText, type Ed } from './ShellCanvas';
import { isMarked, type ShellOp } from './shellDiff';
import { cmAttrs, type CmMarks } from './CommentMode';
import { BASIS, SPEC, insertAt, issuesOf, makeGroup, nodeInfo, popName, type Issue, type PopKey, type SRow, type ShellDoc } from './shellModel';
import { PARAS } from './tocMock';
import type { ShellTab } from './shellStore';
import type { TocOutput } from './tocMock';

/** 依据面板的键值行：无分隔线、行高随内容，靠留白分组（与参考版式一致） */
const KV = { labelWidth: 112, wrap: true, divider: false, minHeight: 32 } as const;
const TAB_LABEL: Record<ShellTab, string> = { points: 'Review points', spec: 'Output spec' };

function Refs({ ids, onJump }: { ids: string[]; onJump: (p: string) => void }) {
  return <>{ids.map((p) => <button key={p} type="button" className="rv-pref" title={'Open ' + p + ' in the SAP'} onClick={() => onJump(p)}>{p}</button>)}</>;
}

/** 依据原句摘录：直接给出 SAP 段落原文，命中的词高亮；需要上下文时再打开原文查看器 */
function SapExcerpt({ para, term, onOpen }: { para: string; term: string; onOpen: (p: string) => void }) {
  const p = PARAS.find((x) => x.id === para);
  if (!p) return null;
  const text = p.segs.map((x) => x.t).join('');
  const at = term ? text.toLowerCase().indexOf(term.toLowerCase()) : -1;
  return (
    <figure className="rv-quote">
      <blockquote className="rv-quote__text">
        {at < 0 ? text : <>{text.slice(0, at)}<mark>{text.slice(at, at + term.length)}</mark>{text.slice(at + term.length)}</>}
      </blockquote>
      <figcaption className="rv-quote__cap wiz-text-caption">
        <span>SAP {para}</span>
        <button type="button" className="rv-pref" onClick={() => onOpen(para)}>View in SAP</button>
      </figcaption>
    </figure>
  );
}
/** 依据说明里引号中的原文片段，作为摘录的高亮词 */
const termOf = (note: string) => note.match(/"([^"]+)"/)?.[1] ?? '';

interface Props {
  ed: Ed | null;
  out: TocOutput;
  pop: PopKey;
  tab: ShellTab;
  setTab: (t: ShellTab) => void;
  onJump: (para: string) => void;
  /** 面板下半区的 SAP 原文；与上半区之间的分隔线可拖动 */
  source: ReactNode;
  split: number;
  onSplit: (delta: number) => void;
  onSplitStart: () => void;
  onSplitEnd: () => void;
  /** Comment 模式：Review point 条目与 Output spec 字段带锚点属性与序号 */
  cm?: CmMarks;
}

/** 右侧面板：无选中时为 Review points / Output spec 两个页签；选中对象后显示它的依据、问题与修复动作。
 *  面板只解释、不编辑（ds-5.0 §2.2.3）：唯一的操作是 Issues 的就地修复；其余编辑都在 Shell 对象上（原位改字、手柄菜单、工具条、局部修改层） */
export function ShellBasisPanel({ ed, out, pop, tab, setTab, onJump, source, split, onSplit, onSplitStart, onSplitEnd, cm }: Props) {
  const [levels, setLevels] = useState('');
  const doc = ed?.doc;
  const info = doc && ed ? nodeInfo(doc, ed.sel) : null;
  const issues = ed?.issues ?? [];
  const canEdit = !!ed && !ed.readOnly;
  const spec = SPEC[out.id];
  const popOp = ed?.h.pending?.patch.ops.find((o): o is Extract<ShellOp, { op: 'def' }> => o.op === 'def' && isMarked(ed.doc, o));

  // ---- 修复动作 ----
  /** 修复一条 Review point；处理完自动跳到下一条（按列表顺序），没有剩余时回到列表 */
  const fix = (i: Issue) => {
    if (!ed || !doc) return;
    const { rows } = doc;
    let next: ShellDoc | null = null;
    if (i.fix === 'add' && i.q) {
      const g = makeGroup(i.q, () => ed.newId('g')), at = insertAt(rows, i.q);
      next = { ...doc, rows: [...rows.slice(0, at), ...g, ...rows.slice(at)] };
    }
    if (i.fix === 'cond') next = { ...doc, rows: rows.map((x) => (x.id === i.node ? { ...x, condition: i.cond } : x)) };
    if (i.fix === 'pop') next = { ...doc, pop: 'FAS', popReason: '' };
    if (i.fix === 'results') next = { ...doc, popFrom: undefined };
    if (i.fix === 'levels') {
      const names = levels.split(/[,，、]/).map((x) => x.trim()).filter(Boolean);
      if (!names.length) return;
      const gi = rows.findIndex((x) => x.id === i.rowId);
      const add: SRow[] = names.map((nm) => ({ id: ed.newId('n'), kind: 'lv', of: i.parent, label: nm, basis: 'human', reason: 'Category levels set by statistician', cell: 'cat' }));
      next = { ...doc, rows: [...rows.slice(0, gi), ...add, ...rows.slice(gi + 1)] };
      setLevels('');
    }
    if (!next) return;
    ed.commit(next, ed.sel);
    const before = issues.map((x) => x.id), left = issuesOf(next).filter((x) => x.id !== i.id);
    const after = left.find((x) => before.indexOf(x.id) > before.indexOf(i.id)) ?? left[0];
    if (after) ed.select(after.node, after.refs); else back();
  };
  const fixBtn = (i: Issue) => {
    if (!canEdit) return null;
    if (i.fix === 'add') return <Button size="small" leftIcon="ri-add-line" onClick={() => fix(i)}>Add this row</Button>;
    if (i.fix === 'cond') return <Button size="small" onClick={() => fix(i)}>Add "{i.cond}" condition</Button>;
    if (i.fix === 'pop') return <Button size="small" onClick={() => fix(i)}>Revert to Full Analysis Set</Button>;
    if (i.fix === 'results') return <Button size="small" onClick={() => fix(i)}>Mark as Checked</Button>;
    return (
      <div className="rv-sb__lv">
        <Input size="small" label="Category levels (comma-separated)" placeholder="e.g. A, B, C" value={levels} onChange={(e) => setLevels(e.target.value)} />
        <Button size="small" status={levels.trim() ? 'default' : 'disable'} onClick={() => fix(i)}>Apply</Button>
      </div>
    );
  };

  const pickIssue = (i: Issue) => { ed?.select(i.node, i.refs); };
  const back = () => { ed?.select(null); };
  const frame = (top: ReactNode) => (
    <aside className="rv-sb" id="shell-rt" aria-label="Basis">
      <div className="rv-sb__top" style={{ height: split }}>{top}</div>
      <Splitter axis="y" size={0} value={split} min={160} max={640} aria-label="Resize SAP source" onResize={onSplit} onResizeStart={onSplitStart} onResizeEnd={onSplitEnd} />
      {source}
    </aside>
  );

  // ---- 选中对象 ----
  if (ed && doc && info) {
    const mine = issues.filter((i) => i.node === ed.sel);
    return frame(<>
          <PanelHead leading={<IconButton size="medium" className="rv-hang-start" icon="ri-arrow-left-s-line" aria-label={'Back to ' + TAB_LABEL[tab]} title={'Back to ' + TAB_LABEL[tab]} onClick={back} />}
            title={<span title={info.name}>{info.name}</span>} />
          <div className="rv-sb__body">
            <>
              <KeyValueRow label="Basis type" {...KV}><span className={info.basis === 'unknown' ? 'rv-kind' : undefined}>{BASIS[info.basis]}</span></KeyValueRow>
              <KeyValueRow label="Meaning" {...KV}>{info.meaning}</KeyValueRow>
              {info.refs.length > 0 && <KeyValueRow label="Basis" {...KV}><div className="rv-quotes">{info.refs.map((p) => <SapExcerpt key={p} para={p} term={termOf(info.refNote)} onOpen={onJump} />)}</div></KeyValueRow>}
              {info.note && <KeyValueRow label="Note" {...KV}>{info.note}</KeyValueRow>}
              {mine.length > 0 && (
                <KeyValueRow label={'Issues ' + mine.length} {...KV}>
                  <div className="rv-sb__fixes">
                    {mine.map((i) => (
                      <div key={i.id} className="rv-sb__fix">
                        <span className="rv-sb__issbody"><span className="rv-kind wiz-text-caption">{i.kind}</span><span>{i.text}</span></span>
                        {fixBtn(i)}
                      </div>
                    ))}
                  </div>
                </KeyValueRow>
              )}
            </>
          </div>
    </>);
  }

  // ---- 未选中：两个页签 ----
  const n = issues.length;
  return frame(<>
        <div className="rv-sb__tabs">
          <Tabs variant="style-b" aria-label="Shell panel" value={tab} onChange={(v) => setTab(v as ShellTab)}
            items={[{ value: 'points', label: n ? `Review points ${n}` : 'Review points' }, { value: 'spec', label: 'Output spec' }]} />
        </div>
        <div className="rv-sb__body">
          {tab === 'points' && (
            !ed || n === 0 ? (
              <EmptyState className="rv-review-empty" title={<>
                <i className="rv-review-empty__icon ri-inbox-line" aria-hidden="true" />
                No open review points.
              </>} />
            ) : <ul className="rv-sb__list">
                  {issues.map((i) => (
                    <li key={i.id}><button type="button" className="rv-sb__iss wiz-text-body-2" {...cmAttrs(cm, 'reviewPoint', i.id, 'Review point › ' + i.kind)} onClick={() => pickIssue(i)}>
                      <span className="rv-kind wiz-text-caption">{i.kind}</span><span>{i.text}</span>
                    </button></li>
                  ))}
                </ul>
          )}
          {tab === 'spec' && <>
            <KeyValueRow label="Population" {...KV} {...cmAttrs(cm, 'specField', 'population', 'Output spec › Population')}>
              <span>{popOp ? <DiffText before={popName(popOp.before)} after={popName(pop)} /> : popName(pop) || 'Not set'} <Refs ids={out.popSrc} onJump={onJump} /></span>
              {doc?.popFrom !== undefined && doc.popFrom !== doc.pop && <span className="rv-sb__warn wiz-text-caption">Changed from {popName(doc.popFrom) || 'none'}. Results that use it need checking.</span>}
            </KeyValueRow>
            <KeyValueRow label="Inclusion & records returned" {...KV} {...cmAttrs(cm, 'specField', 'scope', 'Output spec › Inclusion & records returned')}><span>{out.scope} <Refs ids={out.scopeSrc} onJump={onJump} /></span></KeyValueRow>
            <KeyValueRow label="Method" {...KV} {...cmAttrs(cm, 'specField', 'method', 'Output spec › Method')}>{spec?.method ?? out.present}</KeyValueRow>
            <KeyValueRow label="Source" {...KV} {...cmAttrs(cm, 'specField', 'source', 'Output spec › Source')}>
              <span className="rv-sb__src">
                <span>SAP §4.2.3 <Refs ids={spec?.src ?? out.popSrc} onJump={onJump} /></span>
                {spec?.rules.map((r) => <span key={r} className="rv-sb__muted wiz-text-caption">{r}</span>)}
              </span>
            </KeyValueRow>
          </>}
        </div>
  </>);
}
