import { fireEvent, render, screen } from '@testing-library/react';
import { ZoomControl } from './ZoomControl';

const OPTS = [{ label: '90%', value: '90' }, { label: '100%', value: '100' }, { label: '115%', value: '115' }];

describe('ZoomControl', () => {
  it('[−] [+] 切到相邻档位；到两端时禁用', () => {
    const onChange = vi.fn();
    const { rerender } = render(<ZoomControl options={OPTS} value="100" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(onChange).toHaveBeenLastCalledWith('115');
    fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
    expect(onChange).toHaveBeenLastCalledWith('90');
    rerender(<ZoomControl options={OPTS} value="115" onChange={onChange} />);
    expect((screen.getByRole('button', { name: 'Zoom in' }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('点比例展开档位菜单，选中即切换并关闭', () => {
    const onChange = vi.fn();
    render(<ZoomControl options={OPTS} value="100" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Zoom level 100%' }));
    fireEvent.click(screen.getByRole('menuitem', { name: '90%' }));
    expect(onChange).toHaveBeenCalledWith('90');
    expect(screen.queryByRole('menu')).toBeNull();
  });
  it('disabled 时三个部分都不可用', () => {
    render(<ZoomControl options={OPTS} value="100" onChange={() => undefined} disabled />);
    expect((screen.getByRole('button', { name: 'Zoom out' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: /Zoom level/ })).toBeNull();
  });
});
