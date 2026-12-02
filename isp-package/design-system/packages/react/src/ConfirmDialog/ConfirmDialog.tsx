import { useEffect, type ReactNode } from 'react';
import { Button } from '../Button/Button';
import { Modal } from '../Modal/Modal';
import './ConfirmDialog.css';

export interface ConfirmDialogProps {
  open?: boolean;
  /** 动词开头的标题式大小写，如 Discard Changes? */
  title: string;
  /** 先说后果，再说不会受影响的部分；一两句 */
  description: ReactNode;
  /** 确认要做的动作，动词开头，如 Discard Changes。不要写 OK / Confirm */
  confirmLabel: string;
  children?: ReactNode;
  showConfirm?: boolean;
  width?: number;
  /** 退回的动作，动词开头，如 Keep Editing。不要写 Cancel */
  cancelLabel: string;
  /** danger：右侧为实心 Danger 主操作，左侧为取消或回撤；default：确认为主按钮 */
  tone?: 'default' | 'danger';
  onConfirm: () => void;
  /** 退回：点取消按钮、右上角关闭、Esc、遮罩都走这里 */
  onCancel: () => void;
}

/**
 * 二次确认 / 拦截弹窗（Atlas 框架：宽 440；破坏性确认时标题前带 32 的红色警示图标块）。
 * 破坏性确认的实心 Danger 主按钮在右，取消或回撤在左并初始聚焦。
 * 文案必须按 ui_content_writer skill 写（边界情况弹窗不得自拟）。
 */
export function ConfirmDialog({ open = true, title, description, confirmLabel, cancelLabel, tone = 'default', onConfirm, onCancel, children, showConfirm = true, width = 440 }: ConfirmDialogProps) {
  // 破坏性确认：初始焦点落在安全选项上（Modal 默认聚焦第一个可聚焦元素，即关闭按钮）
  useEffect(() => { if (open && tone === 'danger') document.querySelector<HTMLElement>('.wiz-confirm__safe')?.focus(); }, [open, tone]);
  const danger = tone === 'danger';
  return (
    <Modal open={open} title={<>{danger && <span className="wiz-confirm__icon" aria-hidden="true"><i className="ri-error-warning-line" /></span>}{title}</>} width={width} onClose={onCancel}
      footer={<>
        <Button className={danger ? 'wiz-confirm__safe' : undefined} onClick={onCancel}>{cancelLabel}</Button>
        {showConfirm && <Button variant={danger ? 'danger' : 'primary'} dangerStyle="solid" onClick={onConfirm}>{confirmLabel}</Button>}
      </>}>
      <p className="wiz-confirm__text">{description}</p>
      {children}
    </Modal>
  );
}
