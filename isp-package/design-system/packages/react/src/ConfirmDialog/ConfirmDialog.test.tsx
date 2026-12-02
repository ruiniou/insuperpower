import { render, screen, fireEvent } from '@testing-library/react';
import { ConfirmDialog } from './ConfirmDialog';

const base = { title: 'Discard Changes?', description: 'This Study has not been created yet.', confirmLabel: 'Discard Changes', cancelLabel: 'Keep Editing' };

describe('ConfirmDialog', () => {
  it('danger：取消或回撤在左且初始聚焦，实心 Danger 主按钮在右；Esc / 关闭 / 取消都走 onCancel', () => {
    const onConfirm = vi.fn(); const onCancel = vi.fn();
    render(<ConfirmDialog {...base} tone="danger" onConfirm={onConfirm} onCancel={onCancel} />);
    const [first, second] = screen.getAllByRole('button').filter((b) => /Discard|Keep/.test(b.textContent ?? ''));
    expect(first).toHaveTextContent('Keep Editing');
    expect(second).toHaveTextContent('Discard Changes');
    expect(second).toHaveClass('wiz-button--danger-solid');
    expect(document.activeElement).toBe(first);
    fireEvent.click(first); fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(2); expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(second);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
  it('default：取消在左，确认为主按钮在右', () => {
    render(<ConfirmDialog {...base} confirmLabel="Archive Study" cancelLabel="Not Now" onConfirm={() => {}} onCancel={() => {}} />);
    const [first, second] = screen.getAllByRole('button').filter((b) => /Archive|Not Now/.test(b.textContent ?? ''));
    expect(first).toHaveTextContent('Not Now'); expect(second).toHaveTextContent('Archive Study');
    expect(second.className).toMatch(/primary/);
  });
});
