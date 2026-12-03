import { PopoverMenu } from '../PopoverMenu/PopoverMenu';
import { cx } from '../cx';
import './ZoomControl.css';

export interface ZoomOption {
  label: string;
  value: string;
}

export interface ZoomControlProps {
  /** 可选档位，按从小到大排列；[−] [+] 在相邻档位间切换 */
  options?: ZoomOption[];
  size?: 'small' | 'medium';
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

const DEFAULT_OPTIONS: ZoomOption[] = [
  { label: '75%', value: '75' },
  { label: '100%', value: '100' },
  { label: '150%', value: '150' },
  { label: '200%', value: '200' },
];

/**
 * 缩放复合控件（移植自 Atlas ZoomControl）：带边框的一组 [−] [当前比例] [+]。
 * 比例按钮常态无填充、悬停浅灰底，点击展开档位菜单（PopoverMenu，含边缘检测与背景惰性）；到最小 / 最大档时对应按钮禁用。
 */
export function ZoomControl({ options = DEFAULT_OPTIONS, size = 'small', value, onChange, disabled = false, className }: ZoomControlProps) {
  const i = options.findIndex((o) => o.value === value);
  const current = i >= 0 ? options[i] : undefined;
  const canOut = !disabled && i > 0;
  const canIn = !disabled && i >= 0 && i < options.length - 1;
  return (
    <div className={cx('wiz-zoom', size === 'medium' && 'wiz-zoom--medium', disabled && 'is-disabled', className)} role="group" aria-label="Zoom">
      <button type="button" className="wiz-zoom__step" aria-label="Zoom out" title="Zoom out" disabled={!canOut} onClick={() => canOut && onChange(options[i - 1].value)}>
        <i className="ri-subtract-line" aria-hidden="true" />
      </button>
      {disabled
        ? <span className={cx('wiz-zoom__level', size === 'medium' ? 'wiz-text-body-2' : 'wiz-text-caption')}>{current?.label ?? value + '%'}</span>
        : <PopoverMenu align="right" width={96} className="wiz-zoom__menu"
            items={options.map((o) => ({ label: o.label, value: o.value, selected: o.value === value, onClick: () => onChange(o.value) }))}
            trigger={<button type="button" className={cx('wiz-zoom__level', size === 'medium' ? 'wiz-text-body-2' : 'wiz-text-caption')} aria-label={'Zoom level ' + (current?.label ?? value + '%')}>{current?.label ?? value + '%'}</button>} />}
      <button type="button" className="wiz-zoom__step" aria-label="Zoom in" title="Zoom in" disabled={!canIn} onClick={() => canIn && onChange(options[i + 1].value)}>
        <i className="ri-add-line" aria-hidden="true" />
      </button>
    </div>
  );
}
