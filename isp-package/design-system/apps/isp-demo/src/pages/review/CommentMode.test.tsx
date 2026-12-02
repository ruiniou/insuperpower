import { within, fireEvent, render, screen } from '@testing-library/react';
import { CopilotPanel } from '../../CopilotPanel';
import { resetReviewUi } from '../../store/review';
import { S } from '../../store/selectors';
import { resetDb } from '../../store/store';
import { ReviewShellPage } from './ReviewShellPage';

const EID = 'EVT-003';
beforeEach(() => { resetDb(); resetReviewUi(); const e = S.event(EID)!; e.flow.st.toc = 'locked'; e.flow.st.shell = 'review'; });
const toggle = () => screen.getByRole('button', { name: 'Comment' });
const bar = () => screen.queryByRole('toolbar', { name: 'Comments' });
const bubble = () => screen.queryByRole('dialog');
const row = (id: string) => document.getElementById('row-' + id)!;
const dots = () => Array.from(document.querySelectorAll<HTMLElement>('.rv-work [data-cm][data-cm-n]')).map((el) => el.dataset.cmId + '=' + el.dataset.cmN);
/** 点选对象并在气泡里写一条意见（Enter 保存） */
const add = (el: Element, text: string) => {
  fireEvent.click(el);
  const box = screen.getByPlaceholderText('Comment');
  fireEvent.change(box, { target: { value: text } });
  fireEvent.keyDown(box, { key: 'Enter' });
};

describe('Shell Comment 模式（handoff 21）', () => {
  it('入口在 Lock + Approve 左侧，是开关；模式中工具条禁用', () => {
    render(<ReviewShellPage eid={EID} />);
    const btns = Array.from(document.querySelectorAll('.rv-hdr__acts button')).map((b) => b.getAttribute('aria-label') || b.textContent);
    expect(btns.indexOf('Comment')).toBeLessThan(btns.indexOf('Lock + Approve'));
    expect(toggle().getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(toggle());
    expect(toggle().getAttribute('aria-pressed')).toBe('true');
    expect((screen.getByRole('button', { name: 'Undo' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('点选打开气泡、不触发原行为；空意见不能添加；逐条添加后出现序号与底部条', () => {
    render(<ReviewShellPage eid={EID} />);
    fireEvent.click(toggle());
    fireEvent.click(row('g-q1-l1'));
    expect(row('g-q1-l1').classList.contains('is-sel')).toBe(false);
    expect(bubble()).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add' }).className).toContain('disable');
    fireEvent.keyDown(screen.getByPlaceholderText('Comment'), { key: 'Escape' });
    expect(bubble()).toBeNull();
    expect(bar()).toBeNull();
    add(row('g-q1-l1'), 'One');
    add(document.querySelector('[data-cm="column"]')!, 'Two');
    add(document.querySelector('[data-cm="reviewPoint"]')!, 'Three');
    expect(bar()!.textContent).toContain('3 comments');
    expect(dots()).toHaveLength(3);
  });

  it('再点已选对象打开原气泡可改可删，删除后重新编号', () => {
    render(<ReviewShellPage eid={EID} />);
    fireEvent.click(toggle());
    add(row('g-q1-l1'), 'One');
    add(row('g-q1-l0'), 'Two');
    add(document.querySelector('[data-cm="footnote"]')!, 'Three');
    fireEvent.click(row('g-q1-l1'));
    expect((screen.getByPlaceholderText('Comment') as HTMLTextAreaElement).value).toBe('One');
    expect(dots()).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Delete comment 1' }));
    expect(dots().sort()).toEqual(['g-q1-l0=1', expect.stringMatching(/=2$/)].sort());
  });

  it('Esc 先关气泡再退出模式；退出后再进，意见还在', () => {
    render(<ReviewShellPage eid={EID} />);
    fireEvent.click(toggle());
    add(row('g-q1-l1'), 'Keep');
    fireEvent.click(row('g-q1-l0'));
    fireEvent.keyDown(screen.getByPlaceholderText('Comment'), { key: 'Escape' });
    expect(toggle().getAttribute('aria-pressed')).toBe('true');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(toggle().getAttribute('aria-pressed')).toBe('false');
    expect(dots()).toHaveLength(0);
    fireEvent.click(toggle());
    expect(bar()!.textContent).toContain('1 comment');
  });

  it.each(['floating', 'composer'])('从 %s 发送完整批注与补充指令', (entry) => {
    render(<><ReviewShellPage eid={EID} /><CopilotPanel route={{ name: 'studies' }} onClose={() => undefined} /></>);
    fireEvent.click(toggle());
    add(row('g-q1-l1'), 'Check levels');
    add(document.querySelector('[data-cm="sapPara"]')!, 'Wrong paragraph');
    expect(screen.getByRole('button', { name: 'Remove 2 comments' })).toBeTruthy();
    const box = screen.getByPlaceholderText('Ask Copilot');
    fireEvent.change(box, { target: { value: 'Fix both' } });
    if (entry === 'floating') fireEvent.click(within(bar()!).getByRole('button', { name: 'Send' }));
    else fireEvent.keyDown(box, { key: 'Enter' });
    expect(screen.getByText(/1\. Check levels\s+2\. Wrong paragraph\s+Fix both/)).toBeTruthy();
    expect(document.querySelectorAll('.wiz-user-chat-comments .wiz-comment-summary')).toHaveLength(1);
    expect(toggle().getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(toggle());
    expect(bar()).toBeNull();
  });
});
