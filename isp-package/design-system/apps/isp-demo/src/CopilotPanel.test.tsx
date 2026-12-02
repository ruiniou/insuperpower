import { act, fireEvent, render, screen } from '@testing-library/react';
import { publishComments } from './copilotBus';
import { CopilotPanel } from './CopilotPanel';

it('supports comment-only send and removal from the composer', () => {
  const remove = vi.fn();
  render(<CopilotPanel route={{ name: 'studies' }} onClose={() => undefined} />);
  act(() => publishComments({
    request: { eventId: 'EVT-005', step: 'shell', output: '14.1', comments: [{ objectId: 'total', objectType: 'column', label: 'Total', text: 'Rename' }] },
    outputLabel: 'Table 14.1', remove, finish: () => publishComments(null),
  }));
  fireEvent.click(screen.getByRole('button', { name: 'Remove 1 comment' }));
  expect(remove).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  expect(screen.getByText('1. Rename')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Remove 1 comment' })).toBeNull();
});
