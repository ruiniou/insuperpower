import { useState, type ReactNode } from 'react';
import { Button, EmptyState, IconButton, Input, KeyValueRow, PanelHead, SegmentedControl, Select, Status, Tabs } from '@wiz/react';
import type { Ed } from './ShellCanvas';
import { BASIS, FMTS, FMT_RE, POPS, SPEC, dispLabel, insertAt, makeGroup, nodeInfo, popName, reqOf, type Issue, type PopKey, type SRow } from './shellModel';
import type { ShellTab } from './shellStore';
import type { TocOutput } from './tocMock';

const KW = 96;
const TAB_LABEL: Record<ShellTab, string> = { points: 'Review points', spec: 'Output spec' };

function Refs({ ids, onJump }: { ids: string[]; onJump: (p: string) => void }) {
  return <>{ids.map((p) => <button key={p} type="button" className="rv-pref" title={'Go to ' + p + ' in the SAP'} onClick={() => onJump(p)}>{p}</button>)}</>;
}

interface Props {
  ed: Ed | null;
  out: TocOutput;
  pop: PopKey;
  tab: ShellTab;
  setTab: (t: ShellTab) => void;
  onJump: (para: string) => void;
  /** 面板下半部的 SAP 原文 */
  source: ReactNode;
}

/** 右侧面板：无选中时为 Review points / Output spec 两个页签；选中对象后显示它的依据、问题与修复动作 */
export function ShellBasisPanel({ ed, out, pop, tab, setTab, onJump, source }: Props) {
  /** 修订表单只对打开它的对象生效；选中别的对象即收起 */
  const [reviseFor, setReviseFor] = useState<string | null>(null);
  const [cond, setCond] = useState('');
  const [reason, setReason] = useState('');
  const [rpop, setRpop] = useState<PopKey>('FAS');
  const [levels, setLevels] = useState('');
  const doc = ed?.doc;
  const info = doc && ed ? nodeInfo(doc, ed.sel) : null;
  const issues = ed?.issues ?? [];
  const canEdit = !!ed && !ed.readOnly;
  const spec = SPEC[out.id];

  // ---- 修复动作 ----
  const fix = (i: Issue) => {
    if (!ed || !doc) return;
    const { rows } = doc;
    if (i.fix === 'add' && i.q) {
      const g = makeGroup(i.q, () => ed.newId('g')), at = insertAt(rows, i.q);
      ed.commit({ ...doc, rows: [...rows.slice(0, at), ...g, ...rows.slice(at)] }, g[0].id);
    }
    if (i.fix === 'cond') ed.commit({ ...doc, rows: rows.map((x) => (x.id === i.node ? { ...x, condition: i.cond } : x)) }, i.node);
    if (i.fix === 'pop') ed.commit({ ...doc, pop: 'FAS', popReason: '' }, ed.sel);
    if (i.fix === 'results') ed.commit({ ...doc, popFrom: undefined }, ed.sel);
    if (i.fix === 'levels') {
      const names = levels.split(/[,，、]/).map((x) => x.trim()).filter(Boolean);
      if (!names.length) return;
      const gi = rows.findIndex((x) => x.id === i.rowId);
      const add: SRow[] = names.map((nm) => ({ id: ed.newId('n'), kind: 'lv', of: i.parent, label: nm, basis: 'human', reason: 'Category levels set by statistician', cell: 'cat' }));
      ed.commit({ ...doc, rows: [...rows.slice(0, gi), ...add, ...rows.slice(gi + 1)] }, add[0].id);
      setLevels('');
    }
  };
  const fixBtn = (i: Issue) => {
    if (!canEdit) return null;
    if (i.fix === 'add') return <Button size="small" leftIcon="ri-add-line" onClick={() => fix(i)}>Add this row</Button>;
    if (i.fix === 'cond') return <Button size="small" onClick={() => fix(i)}>Add "{i.cond}" condition</Button>;
    if (i.fix === 'pop') return <Button size="small" onClick={() => fix(i)}>Revert to Full Analysis Set</Button>;
    if (i.fix === 'results') return <Button size="small" onClick={() => fix(i)}>Mark results as checked</Button>;
    return (
      <div className="rv-sb__lv">
        <Input size="small" label="Category levels (comma-separated)" placeholder="e.g. A, B, C" value={levels} onChange={(e) => setLevels(e.target.value)} />
        <Button size="small" status={levels.trim() ? 'default' : 'disable'} onClick={() => fix(i)}>Apply</Button>
      </div>
    );
  };

  const pickIssue = (i: Issue) => { ed?.select(i.node, i.refs); };
  const revise = !!ed && reviseFor !== null && reviseFor === ed.sel;
    const openRevise = (target: string) => {
    const r = doc?.rows.find((x) => x.id === target);
    setCond(r?.condition ?? ''); setReason(''); setRpop(doc?.pop ?? 'FAS'); setReviseFor(target);
  };
  const back = () => { ed?.select(null); setReviseFor(null); };
  const frame = (top: ReactNode) => (
    <aside className="rv-sb" id="shell-rt" aria-label="Basis">
      <div className="rv-sb__top">{top}</div>
      {source}
    </aside>
  );

  // ---- 选中对象 ----
  if (ed && doc && info) {
    const grp = info.row?.kind === 'group' ? info.row : null;
    const fmt = grp?.label.match(FMT_RE)?.[1];
    const foot = info.foot;
    const mine = issues.filter((i) => i.node === ed.sel);
    const scopes = doc.kind === 'listing'
      ? doc.cols.map((c) => ({ value: c.id, label: 'Field: ' + c.label }))
      : doc.rows.filter((r) => r.kind === 'group').map((r) => ({ value: r.id, label: dispLabel(r) }));
    const applyRevise = () => {
      if (info.kind === 'title') {
        if (rpop !== doc.pop) ed.commit({ ...doc, pop: rpop, popReason: rpop === 'FAS' ? '' : reason.trim(), popFrom: doc.popFrom ?? doc.pop }, 'title');
      } else if (grp) {
        const q = reqOf(grp.req), match = !!q && (q.cond ?? '') === cond.trim();
        ed.commit({ ...doc, rows: doc.rows.map((x) => (x.id === grp.id ? { ...x, condition: cond.trim(), basis: match ? 'req' : 'human', reason: match ? '' : reason.trim() } : x)) }, grp.id);
      }
      setReviseFor(null);
    };
    return frame(<>
          <PanelHead leading={<IconButton size="medium" icon="ri-arrow-left-line" aria-label={'Back to ' + TAB_LABEL[tab]} title={'Back to ' + TAB_LABEL[tab]} onClick={back} />}
            title={<span title={info.name}>{info.name}</span>} />
          <div className="rv-sb__body">
            {!revise ? <>
              <KeyValueRow label="Basis type" labelWidth={KW} wrap><Status variant="style1" tone={info.basis === 'unknown' ? 'yellow' : 'grey'} textCase="normal">{BASIS[info.basis]}</Status></KeyValueRow>
              <KeyValueRow label="Meaning" labelWidth={KW} wrap>{info.meaning}</KeyValueRow>
              {info.refs.length > 0 && <KeyValueRow label="Basis" labelWidth={KW} wrap><span><Refs ids={info.refs} onJump={onJump} /> <span className="rv-sb__muted">{info.refNote}</span></span></KeyValueRow>}
              {info.note && <KeyValueRow label="Note" labelWidth={KW} wrap>{info.note}</KeyValueRow>}
              {mine.length > 0 && (
                <KeyValueRow label={'Issues ' + mine.length} labelWidth={KW} wrap>
                  <div className="rv-sb__fixes">
                    {mine.map((i) => (
                      <div key={i.id} className="rv-sb__fix">
                        <span><Status variant="style1" tone="yellow" textCase="normal">{i.kind}</Status> {i.text}</span>
                        {fixBtn(i)}
                      </div>
                    ))}
                  </div>
                </KeyValueRow>
              )}
              {fmt && (
                <KeyValueRow label="Result format" labelWidth={KW} wrap>
                  <SegmentedControl aria-label="Result format" items={FMTS.map((m) => ({ value: m, label: m, disabled: !canEdit }))} value={fmt}
                    onChange={(m) => grp && ed.commit({ ...doc, rows: doc.rows.map((x) => (x.id === grp.id ? { ...x, label: x.label.replace(FMT_RE, ', ' + m) } : x)) }, grp.id)} />
                </KeyValueRow>
              )}
              {foot && (
                <KeyValueRow label="Applies to" labelWidth={KW} wrap>
                  <Select size="small" aria-label="Applies to" disabled={!canEdit} options={[{ value: 'all', label: 'Whole output' }, ...scopes]}
                    value={scopes.some((o) => o.value === foot.scope) ? foot.scope : 'all'}
                    onChange={(v) => ed.commit({ ...doc, foots: doc.foots.map((x) => (x.id === foot.id ? { ...x, scope: v } : x)) }, 'foot:' + foot.id)} />
                </KeyValueRow>
              )}
              {canEdit && (grp || info.kind === 'title' || foot) && (
                <div className="rv-sb__foot">
                  {grp && <Button size="small" onClick={() => openRevise(grp.id)}>Edit definition</Button>}
                  {info.kind === 'title' && <Button size="small" onClick={() => openRevise('title')}>Revise analysis population</Button>}
                  {foot && <Button size="small" variant="danger" onClick={() => ed.commit({ ...doc, foots: doc.foots.filter((x) => x.id !== foot.id) }, null)}>Delete footnote</Button>}
                </div>
              )}
            </> : <>
              <KeyValueRow label="Scope" labelWidth={KW} wrap>{grp ? `"${grp.label}" and its ${doc.rows.filter((x) => x.of === grp.id).length} sub-rows` : 'Title and analysis population'}</KeyValueRow>
              <div className="rv-sb__form">
                {grp && <Input size="small" label="Applies when" placeholder="e.g. Females only; leave empty for no condition" value={cond} onChange={(e) => setCond(e.target.value)} />}
                {info.kind === 'title' && (
                  <div className="rv-sb__field">
                    <span className="rv-sb__lbl" id="rv-pop-lbl">Analysis population</span>
                    <SegmentedControl aria-labelledby="rv-pop-lbl" items={[...(Object.keys(POPS) as PopKey[]).map((k) => ({ value: k, label: k })), { value: '', label: 'None' }]} value={rpop} onChange={(v) => setRpop(v as PopKey)} />
                  </div>
                )}
                <Input size="small" label="Reason" required hint="Recorded in the audit trail" value={reason} onChange={(e) => setReason(e.target.value)} />
                <KeyValueRow label="Impact" labelWidth={KW} wrap>{info.kind === 'title' ? `This output ${out.no}: title, Output spec and every result that uses the population` : `This output ${out.no}`}</KeyValueRow>
              </div>
              <div className="rv-sb__foot">
                <Button variant="link" onClick={() => setReviseFor(null)}>Cancel</Button>
                <Button size="small" variant="primary" status={reason.trim() ? 'default' : 'disable'} onClick={applyRevise}>Apply revision</Button>
              </div>
            </>}
          </div>
    </>);
  }

  // ---- 未选中：两个页签 ----
  const n = issues.length;
  return frame(<>
        <div className="rv-sb__tabs">
          <Tabs variant="underline" aria-label="Shell panel" value={tab} onChange={(v) => setTab(v as ShellTab)}
            items={[{ value: 'points', label: n ? `Review points ${n}` : 'Review points' }, { value: 'spec', label: 'Output spec' }]} />
        </div>
        <div className="rv-sb__body">
          {tab === 'points' && (
            !ed ? <EmptyState title="No Shell draft" description="This output has no Shell draft in this demo." />
              : n === 0 ? <EmptyState title="No open review points" />
                : <ul className="rv-sb__list">
                  {issues.map((i) => (
                    <li key={i.id}><button type="button" className="rv-sb__iss" onClick={() => pickIssue(i)}>
                      <Status variant="style1" tone="yellow" textCase="normal">{i.kind}</Status><span>{i.text}</span>
                    </button></li>
                  ))}
                </ul>
          )}
          {tab === 'spec' && <>
            <KeyValueRow label="Population" labelWidth={KW} wrap
              action={canEdit ? <Button variant="link" size="small" onClick={() => { ed!.select('title', ['P180']); openRevise('title'); }}>Revise</Button> : undefined}>
              <span>{popName(pop) || 'Not set'} <Refs ids={out.popSrc} onJump={onJump} /></span>
              {doc?.popFrom !== undefined && doc.popFrom !== doc.pop && <span className="rv-sb__warn">Changed from {popName(doc.popFrom) || 'none'}. Results that use it need checking.</span>}
            </KeyValueRow>
            <KeyValueRow label="Inclusion & records returned" labelWidth={KW} wrap><span>{out.scope} <Refs ids={out.scopeSrc} onJump={onJump} /></span></KeyValueRow>
            <KeyValueRow label="Method" labelWidth={KW} wrap>{spec?.method ?? out.present}</KeyValueRow>
            <KeyValueRow label="Source" labelWidth={KW} wrap>
              <span className="rv-sb__src">
                <span>SAP §4.2.3 <Refs ids={spec?.src ?? out.popSrc} onJump={onJump} /></span>
                {spec?.rules.map((r) => <span key={r} className="rv-sb__muted">{r}</span>)}
              </span>
            </KeyValueRow>
          </>}
        </div>
  </>);
}
