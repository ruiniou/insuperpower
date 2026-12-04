import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Button, Input, Popover, SegmentedControl, Select, useEdgeFit, useInertBackground } from '@wiz/react';
import { FOOT_KINDS, POPS, type FootKind, type PopKey } from './shellModel';

/**
 * 对象上的局部修改层（ds-5.0 §2.2.2 / §2.2.3）：改人群、行的适用条件、脚注适用范围，由对象本身触发，不占右侧面板。
 * 固定三块：当前要改的值 + 受影响范围（本输出）+ Apply / Cancel；不填原因。
 * 修改方式只用「Issues」修复动作的模式：① 选择 / 补充一个条件值，② 切换为一个有限选项。
 */
function DefPop({ label, trigger, open, onOpenChange, impact, canApply, onApply, children }: {
  label: string; trigger: ReactNode; open: boolean; onOpenChange: (o: boolean) => void;
  impact: string; canApply: boolean; onApply: () => void; children: ReactNode;
}) {
  const root = useRef<HTMLSpanElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  useEdgeFit(pop, open);
  useInertBackground(open, root);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: globalThis.MouseEvent) => {
      // 下拉选项挂在弹层外面，点选项不算点外部
      if ((e.target as Element).closest?.('[role="listbox"]')) return;
      if (root.current && !root.current.contains(e.target as Node)) onOpenChange(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onOpenChange(false); };
    document.addEventListener('mousedown', onDoc); document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open, onOpenChange]);
  return (
    <span className="rv-def" ref={root} onClick={(e: MouseEvent) => e.stopPropagation()}>
      {trigger}
      {open && (
        <div ref={pop} className="rv-def__float">
          <Popover inline arrow="none" title={label} width={320}
            footer={<>
              <Button size="small" variant="primary" status={canApply ? 'default' : 'disable'} onClick={onApply}>Apply</Button>
              <Button size="small" onClick={() => onOpenChange(false)}>Cancel</Button>
            </>}>
            <div className="rv-def__body">
              {children}
              <div className="rv-def__impact wiz-text-caption"><span>Affects</span><span>{impact}</span></div>
            </div>
          </Popover>
        </div>
      )}
    </span>
  );
}

/** 触发文字：看起来是纸面上的一段文字，悬停出虚线下划线提示可改 */
function DefTrigger({ text, ghost, label, expanded, onOpen }: { text: string; ghost?: boolean; label: string; expanded: boolean; onOpen: () => void }) {
  return <button type="button" className={'rv-def__trigger' + (ghost ? ' is-ghost' : '')} aria-label={label} aria-haspopup="dialog" aria-expanded={expanded} onClick={onOpen}>{text}</button>;
}

/** 分析人群：模式 ② 切换为一个有限选项 */
export function PopulationPop({ pop, outNo, results, canEdit, open, onOpenChange, onApply }: {
  pop: PopKey; outNo: string; results: number; canEdit: boolean; open: boolean; onOpenChange: (o: boolean) => void; onApply: (p: PopKey) => void;
}) {
  const [v, setV] = useState<PopKey>(pop);
  useEffect(() => { if (open) setV(pop); }, [open, pop]);
  const text = pop ? `(${POPS[pop]})` : '(Add population)';
  if (!canEdit) return pop ? <span>{text}</span> : null;
  return (
    <DefPop label="Analysis population" open={open} onOpenChange={onOpenChange} canApply={v !== pop} onApply={() => onApply(v)}
      impact={`This output ${outNo}: title, Output spec and ${results} result rows that use the population`}
      trigger={<DefTrigger text={text} ghost={!pop} label="Change analysis population" expanded={open} onOpen={() => onOpenChange(true)} />}>
      <SegmentedControl aria-label="Analysis population" value={v} onChange={(x) => setV(x as PopKey)}
        items={[...(Object.keys(POPS) as PopKey[]).map((k) => ({ value: k, label: k })), { value: '', label: 'None' }]} />
      <span className="rv-def__hint wiz-text-caption">{v ? POPS[v as Exclude<PopKey, ''>] : 'No population; the title omits the brackets.'}</span>
    </DefPop>
  );
}

/** 行的适用条件：模式 ① 选择 / 补充一个条件值（SAP 给出的条件作为一键选项） */
export function ConditionPop({ cond, sapCond, rowLabel, subRows, outNo, canEdit, open, onOpenChange, onApply }: {
  cond: string; sapCond?: string; rowLabel: string; subRows: number; outNo: string; canEdit: boolean; open: boolean; onOpenChange: (o: boolean) => void; onApply: (c: string) => void;
}) {
  const [v, setV] = useState(cond);
  useEffect(() => { if (open) setV(cond); }, [open, cond]);
  const trigger = cond ? <DefTrigger text={`(${cond})`} label="Change condition" expanded={open} onOpen={() => onOpenChange(true)} /> : <span className="rv-def__anchor" />;
  if (!canEdit) return cond ? <span>({cond})</span> : null;
  return (
    <DefPop label="Applies when" open={open} onOpenChange={onOpenChange} canApply={v.trim() !== cond} onApply={() => onApply(v.trim())}
      impact={`This output ${outNo}: "${rowLabel}" and its ${subRows} sub-rows`}
      trigger={trigger}>
      <Input size="small" aria-label="Condition" placeholder="e.g. Females only; leave empty for no condition" value={v} onChange={(e) => setV(e.target.value)} autoFocus />
      {sapCond && sapCond !== v.trim() && (
        <span className="rv-def__suggest"><Button size="small" onClick={() => setV(sapCond)}>Use "{sapCond}"</Button><span className="wiz-text-caption">From SAP</span></span>
      )}
    </DefPop>
  );
}

/** 脚注的关联位置与类型：模式 ② 切换为一个有限选项；从脚注手柄菜单打开 */
export function FootScopePop({ scope, kind, options, outNo, open, onOpenChange, onApply }: {
  scope: string; kind: FootKind; options: { value: string; label: string }[]; outNo: string; open: boolean; onOpenChange: (o: boolean) => void; onApply: (scope: string, kind: FootKind) => void;
}) {
  const [v, setV] = useState(scope);
  const [k, setK] = useState(kind);
  useEffect(() => { if (open) { setV(scope); setK(kind); } }, [open, scope, kind]);
  const target = options.find((o) => o.value === v)?.label ?? 'Whole output';
  return (
    <DefPop label="Footnote settings" open={open} onOpenChange={onOpenChange} canApply={v !== scope || k !== kind} onApply={() => onApply(v, k)}
      impact={v === 'all' ? `This output ${outNo}: the footnote applies to the whole output` : `This output ${outNo}: "${target}" gets the footnote mark`}
      trigger={<span className="rv-def__anchor" />}>
      <Select size="small" aria-label="Applies to" options={options} value={v} onChange={setV} />
      <SegmentedControl aria-label="Footnote type" value={k} onChange={(x) => setK(x as FootKind)}
        items={(Object.keys(FOOT_KINDS) as FootKind[]).map((x) => ({ value: x, label: FOOT_KINDS[x] }))} />
    </DefPop>
  );
}
