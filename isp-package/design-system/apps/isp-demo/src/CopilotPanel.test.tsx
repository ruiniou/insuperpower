import { act, fireEvent, render, screen } from '@testing-library/react';
import { resetCopilotInbox, sendToCopilot } from './copilotBus';
import { CopilotPanel } from './CopilotPanel';

const item = {
  label: '2 comments · Table 14.1.3.1', tags: ['1 Column › Total', '2 SAP P181'], content: '1. Rename\n2. Wrong paragraph', reply: 'Received 2 comments.',
  request: { eventId: 'EVT-005', step: 'shell' as const, output: '14.1.3.1', comments: [] },
};

describe('Copilot 输入框的批注上下文（中间态）', () => {
  beforeEach(() => { resetCopilotInbox(); vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('投递的批注先作为输入框上下文，不直接发送；可移除', () => {
    render(<CopilotPanel route={{ name: 'studies' }} onClose={() => undefined} />);
    act(() => sendToCopilot(item));
    expect(screen.getByText('2 comments · Table 14.1.3.1')).toBeTruthy();
    expect(screen.queryByText('1 Column › Total')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove 2 comments · Table 14.1.3.1' }));
    expect(screen.queryByText('2 comments · Table 14.1.3.1')).toBeNull();
  });

  it('追加 Prompt 后一起发送：标签为各条批注，正文为编号意见 + Prompt', () => {
    render(<CopilotPanel route={{ name: 'studies' }} onClose={() => undefined} />);
    act(() => sendToCopilot(item));
    const box = screen.getByRole('textbox');
    fireEvent.change(box, { target: { value: 'Fix both' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(screen.getByText('1 Column › Total')).toBeTruthy();
    expect(screen.getByText(/1\. Rename\s+2\. Wrong paragraph\s+Fix both/)).toBeTruthy();
    expect(screen.queryByText('2 comments · Table 14.1.3.1')).toBeNull();
    act(() => { vi.runAllTimers(); });
    expect(screen.getByText('Received 2 comments.')).toBeTruthy();
  });
});
