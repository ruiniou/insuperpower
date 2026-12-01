import { fireEvent, render, screen } from '@testing-library/react';
import { PopoverMenu } from './PopoverMenu';

describe('PopoverMenu 打开时背景惰性', () => {
  it('打开时 html 加 wiz-bg-inert，菜单与触发器可交互；关闭后移除', () => {
    render(<><button type="button">Background</button><PopoverMenu trigger={<button type="button">More</button>} items={[{ label: 'Edit' }]} /></>);
    fireEvent.click(screen.getByText('More'));
    expect(document.documentElement.classList.contains('wiz-bg-inert')).toBe(true);
    expect(screen.getByRole('menu').closest('.wiz-floating')).toBeTruthy();
    expect(screen.getByText('Background').closest('.wiz-floating')).toBeNull();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.documentElement.classList.contains('wiz-bg-inert')).toBe(false);
  });
});
