import { useRef, useState, type HTMLAttributes, type ReactNode } from 'react';
import { cx } from '../cx';
import { Tooltip } from '../Tooltip/Tooltip';
import { PopoverMenu } from '../PopoverMenu/PopoverMenu';
import './Outline.css';

/**
 * 截断提示（同 Atlas 左侧面板规则）：文字被省略时，悬停 400ms 在整行右侧 2px、垂直居中显示全文；未截断不显示。
 * 悬停或聚焦时实测，面板宽度变化后也准确。
 */
function useTruncTip() {
  const ref = useRef<HTMLSpanElement>(null);
  const [cut, setCut] = useState(false);
  const measure = () => { const el = ref.current; setCut(!!el && el.scrollWidth > el.clientWidth + 1); };
  return { ref, cut, measure };
}

/** 条目类型：Table / Listing / Figure（图标在标题前） */
export type OutlineKind = 'table' | 'listing' | 'figure';
/** 输出类型图标与 Atlas 一致（src/icons/Table.svg、Listing.svg、Figure.svg 即 Remix 同名路径） */
export const OUTLINE_KIND_ICON: Record<OutlineKind, string> = { table: 'ri-table-line', listing: 'ri-list-check', figure: 'ri-bar-chart-box-line' };
const KIND_LABEL: Record<OutlineKind, string> = { table: 'Table', listing: 'Listing', figure: 'Figure' };

/** 状态位：行尾只显示一个，优先级 locked > warn > edited > done > 空 */
export type OutlineMark = 'locked' | 'warn' | 'edited' | 'done' | null;
export function outlineMark(s: { locked?: boolean; warn?: boolean; edited?: boolean; done?: boolean }): OutlineMark {
  return s.locked ? 'locked' : s.warn ? 'warn' : s.edited ? 'edited' : s.done ? 'done' : null;
}
const MARK_ICON: Record<'locked' | 'edited' | 'done', string> = { locked: 'ri-lock-line', edited: 'ri-pencil-line', done: 'ri-checkbox-circle-fill' };

export interface OutlineRowProps extends Omit<HTMLAttributes<HTMLButtonElement>, 'title'> {
  kind: OutlineKind;
  /** 编号，如 14.1.3.1 */
  no: string;
  title: string;
  mark?: OutlineMark;
  /** 状态位的悬停文字（Locked / Edited / Reviewed / No source text），黄点的正式说明在详情面板里 */
  markLabel?: string;
  /** 当前项：灰底、主文字色，字重不变 */
  active?: boolean;
  /** 未实现的条目：aria-disabled，指针为默认，不可选 */
  disabled?: boolean;
}

/** Outline 条目行：高 28，`类型图标 编号 标题（单行省略） …… 状态位` */
export function OutlineRow({ kind, no, title, mark = null, markLabel, active, disabled, onClick, className, ...rest }: OutlineRowProps) {
  const tip = useTruncTip();
  return (
    <Tooltip className="wiz-outline__tip" direction="right" delay={400} disabled={!tip.cut} content={`${no} ${title}`}>
    <button type="button" aria-current={active ? 'true' : undefined} aria-disabled={disabled || undefined} className={cx('wiz-outline__row', active && 'is-active', disabled && 'is-disabled', className)}
      onClick={disabled ? undefined : onClick} onMouseEnter={tip.measure} onFocus={tip.measure} {...rest}>
      <i className={cx('wiz-outline__kind', OUTLINE_KIND_ICON[kind])} role="img" aria-label={KIND_LABEL[kind]} />
      <span ref={tip.ref} className="wiz-outline__text"><span className="wiz-outline__no">{no}</span> {title}</span>
      {mark && (
        mark === 'warn'
          ? <span className="wiz-outline__mark is-warn" role="img" aria-label={markLabel ?? 'Needs attention'} title={markLabel}><span className="wiz-outline__dot" /></span>
          : <i className={cx('wiz-outline__mark', mark === 'done' && 'is-done', MARK_ICON[mark])} role="img" aria-label={markLabel ?? mark} title={markLabel} />
      )}
    </button>
    </Tooltip>
  );
}

export interface OutlineGroupProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  no: string;
  title: string;
  /** 已完成 / 总数；全部完成后右侧换成对勾 */
  done: number;
  total: number;
  open: boolean;
  onToggle: () => void;
  children?: ReactNode;
}

/** Outline 分组行：高 28，`展开箭头 编号 标题 …… 已完成/总数` */
export function OutlineGroup({ no, title, done, total, open, onToggle, className, children, ...rest }: OutlineGroupProps) {
  const all = total > 0 && done >= total;
  const tip = useTruncTip();
  return (
    <div className={cx('wiz-outline__group', className)} {...rest}>
      <Tooltip className="wiz-outline__tip" direction="right" delay={400} disabled={!tip.cut} content={`${no} ${title}`}>
      <button type="button" aria-expanded={open} className="wiz-outline__head" onClick={onToggle} onMouseEnter={tip.measure} onFocus={tip.measure}>
        <i className={cx('wiz-outline__chev ri-arrow-down-s-line', !open && 'is-closed')} aria-hidden="true" />
        <span ref={tip.ref} className="wiz-outline__text"><span className="wiz-outline__no">{no}</span> {title}</span>
        {all
          ? <i className="wiz-outline__mark is-done ri-checkbox-circle-fill" role="img" aria-label="All done" />
          : <span className="wiz-outline__count">{done}/{total}</span>}
      </button>
      </Tooltip>
      {open && <div role="group" aria-label={no + ' ' + title}>{children}</div>}
    </div>
  );
}

export interface OutlineFilterOption { value: string; label: string; count: number }
export interface OutlineFilterProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> {
  options: OutlineFilterOption[];
  value: string;
  /** 代表「不筛选」的 value，默认 options[0] */
  allValue?: string;
  onChange: (value: string) => void;
}

/** 带计数的筛选下拉；有筛选时按钮显示当前项并出现清除 */
export function OutlineFilter({ options, value, allValue, onChange, className, ...rest }: OutlineFilterProps) {
  const all = allValue ?? options[0]?.value;
  const active = value !== all;
  const cur = options.find((o) => o.value === value);
  return (
    <div className={cx('wiz-outline__filter', className)} {...rest}>
      <PopoverMenu width={200} onSelect={(v) => onChange(v)}
        items={options.map((o) => ({ value: o.value, selected: o.value === value, label: <span className="wiz-outline__opt"><span>{o.label}</span><span className="wiz-outline__optn">{o.count}</span></span> }))}
        trigger={<button type="button" className={cx('wiz-outline__fbtn', active && 'is-on')} aria-label={'Filter' + (active && cur ? ': ' + cur.label : '')}><i className="ri-filter-3-line" aria-hidden="true" /><span>{active && cur ? cur.label : 'Filter'}</span><i className="ri-arrow-down-s-line" aria-hidden="true" /></button>} />
      {active && <Tooltip content="Clear filter" nowrap><button type="button" className="wiz-outline__fclear" aria-label="Clear filter" onClick={() => onChange(all)}><i className="ri-close-line" aria-hidden="true" /></button></Tooltip>}
    </div>
  );
}
