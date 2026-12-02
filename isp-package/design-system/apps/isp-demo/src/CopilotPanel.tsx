import { useEffect, useRef, useState } from 'react';
import { ChatStream, IconButton, PromptInput, type ChatMessage } from '@wiz/react';
import type { CopilotInboxItem } from './copilotBus';
import { onCopilotInbox, takeCopilotInbox } from './copilotBus';
import type { Route } from './router';
import { S } from './store/selectors';

/** 当前页的上下文标签与占位对话（文案与 index.html 的 copCtx 一致；回复按 Markdown 书写） */
function copilotContext(R: Route): { label: string; ask: string; answer: string } {
  if (R.name === 'studies') return { label: 'Studies', ask: 'Which studies need attention?', answer: '**STU-001** has a newer SAP version than its Primary Analysis Event is using. Open the Event to review the update.' };
  if (R.name === 'studyNew') return { label: 'New Study', ask: '', answer: '' }; // 该页不提供 Copilot，仅满足类型
  if (R.name === 'study') {
    const tab = ({ events: 'Events', asset: 'Asset', dataset: 'Dataset', member: 'Member' } as Record<string, string>)[R.tab] ?? '';
    return { label: `${R.sid} ${tab}`.trim(), ask: 'Summarize what changed in this Study.', answer: 'Open the **Asset** tab to see the latest versions, and the **Events** tab to see which Events are behind.' };
  }
  const name = S.event(R.eid)?.name ?? '';
  if (R.tab === 'workflow') return { label: `${name} Workflow`, ask: 'Which Workflow should I open next?', answer: 'Open the one that is **In review**. Generate Code can start only after the Shell is locked.' };
  const tab = ({ overview: 'Overview', asset: 'Asset', dataset: 'Dataset', member: 'Member' } as Record<string, string>)[R.tab] ?? '';
  return { label: `${name} ${tab}`.trim(), ask: 'What should I do next in this Event?', answer: 'Check **Next steps** below the pipeline:\n\n- Start the steps that are **Ready**.\n- Adopt or keep the steps marked **Update available**.' };
}

const seed = (ask: string, answer: string): ChatMessage[] => [
  { id: 'seed-u', type: 'user', props: { content: ask } },
  { id: 'seed-a', type: 'assistant-text', props: { children: answer } },
];

/** 占位回复：演示 Markdown 渲染（标题、列表、行内代码、引用） */
const demoReply = (label: string, ask: string) =>
  `### ${label}\n\nYou asked: *${ask}*\n\n- Context comes from the page you are on.\n- Object IDs such as \`STU-001\` are shown as inline code.\n\n> Demo reply. Copilot is not connected to an AI service in this prototype.`;

const THINKING_ID = 'thinking';
const REPLY_DELAY = 1400;
const STOP_DELAY = 400;
/** 演示报错：消息里含 “error” 时首次回复失败，Retry 后成功 */
const shouldFail = (text: string, attempt: number) => attempt === 1 && /error/i.test(text);

/** Copilot 卡片：与主卡片并排的独立卡片，宽 360，头部 56。回复为模拟数据，未接 AI 服务 */
export function CopilotPanel({ route, onClose }: { route: Route; onClose: () => void }) {
  const ctx = copilotContext(route);
  const [messages, setMessages] = useState<ChatMessage[]>(() => seed(ctx.ask, ctx.answer));
  const [draft, setDraft] = useState('');
  /** 输入框里待发送的上下文（页面投递的批注）；发送时与文字合成一条消息 */
  const [pending, setPending] = useState<(CopilotInboxItem & { id: string })[]>([]);
  const [running, setRunning] = useState(false);
  const [stopping, setStopping] = useState(false);
  const timer = useRef<number>();

  const clearTimer = () => { window.clearTimeout(timer.current); timer.current = undefined; };
  const reset = (next: ChatMessage[]) => { clearTimer(); setMessages(next); setDraft(''); setRunning(false); setStopping(false); };
  const withoutThinking = (m: ChatMessage[]) => m.filter((x) => x.id !== THINKING_ID);

  // 换页后上下文变了，对话换成该页的占位对话，进行中的回复一并取消
  useEffect(() => { reset(seed(ctx.ask, ctx.answer)); }, [ctx.label, ctx.ask, ctx.answer]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => clearTimer, []);

  /** 插入思考状态，延时后替换为回复或报错；reply 为页面给定的 mock 回复 */
  const respond = (text: string, attempt: number, reply?: string) => {
    setRunning(true);
    setMessages((m) => [...withoutThinking(m), { id: THINKING_ID, type: 'thinking-status', props: { status: 'loading' } }]);
    clearTimer();
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      const id = `${Date.now()}-a`;
      const next: ChatMessage = shouldFail(text, attempt)
        ? { id, type: 'error', props: {
            title: 'Copilot could not reply',
            details: 'The AI service did not respond within 30 seconds. Your message was not lost.',
            onRetry: () => { setMessages((m) => m.filter((x) => x.id !== id)); respond(text, attempt + 1); },
          } }
        : { id, type: 'assistant-text', props: { children: reply ?? demoReply(ctx.label, text) } };
      setMessages((m) => [...withoutThinking(m), next]);
      setRunning(false);
    }, REPLY_DELAY);
  };

  const send = (text: string) => {
    const t = text.trim();
    if ((!t && !pending.length) || running) return;
    const id = `${Date.now()}-u`;
    if (pending.length) {
      // 带批注：标签为每条批注，正文为编号意见，追加的 Prompt 另起一段
      const tags = pending.flatMap((p) => p.tags);
      const content = [...pending.map((p) => p.content), t].filter(Boolean).join('\n\n');
      const onToggleTags = (next: boolean) => setMessages((ms) => ms.map((x) => (x.id === id && x.type === 'user' ? { ...x, props: { ...x.props, tagsExpanded: next } } : x)));
      setMessages((m) => [...m, { id, type: 'user', props: { tags, content, onToggleTags } }]);
      respond(content, 1, pending[0].reply);
      setPending([]);
    } else {
      setMessages((m) => [...m, { id, type: 'user', props: { content: t } }]);
      respond(t, 1);
    }
    setDraft('');
  };

  // 页面投递的批注（如 Shell 的 Comment 模式）：放进输入框作为上下文 chip，输入框获得焦点，用户可追加 Prompt 再发送
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const drain = () => {
      const got = takeCopilotInbox();
      if (!got.length) return;
      setPending((cur) => [...cur, ...got.map((m, k) => ({ ...m, id: `${Date.now()}-${k}` }))]);
      // 面板可能刚从收起（inert）展开：重试几次直到输入框拿到焦点
      let tries = 0;
      const focus = () => {
        const ta = panel.current?.querySelector('textarea');
        ta?.focus();
        if (ta && document.activeElement !== ta && ++tries < 10) window.setTimeout(focus, 30);
      };
      window.setTimeout(focus, 0);
    };
    drain();
    return onCopilotInbox(drain);
  }, []);

  const stop = () => {
    clearTimer();
    setStopping(true);
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      setMessages((m) => [...withoutThinking(m), { id: `${Date.now()}-a`, type: 'assistant-text', props: { children: 'Response stopped.' } }]);
      setRunning(false);
      setStopping(false);
    }, STOP_DELAY);
  };

  return (
    <aside className="app-cop" aria-label="Copilot" ref={panel}>
      <header className="app-cop__head">
        <span className="app-cop__title"><i className="wiz-logo-icon" aria-hidden="true" />Copilot</span>
        <span className="app-cop__acts">
          <IconButton size="compact" color="grey" icon="ri-chat-new-line" aria-label="New chat" title="New chat"
            onClick={() => reset([{ id: 'new', type: 'assistant-text', props: { children: 'New conversation. Ask about what is on this page.' } }])} />
          <IconButton size="medium" icon="ri-close-line" aria-label="Close Copilot" title="Close Copilot" onClick={onClose} />
        </span>
      </header>
      <ChatStream className="app-cop__stream" messages={messages}
        footer={<PromptInput value={draft} onChange={setDraft} onSend={send} onStop={stop} running={running} stopping={stopping} runningText="Copilot is replying"
          placeholder={pending.length ? 'Add a prompt (optional)' : 'Ask Copilot'}
          contextItems={pending.map((p) => ({ id: p.id, label: p.label, title: p.content }))}
          onRemoveContext={(cid) => setPending((cur) => cur.filter((p) => p.id !== cid))} />} />
    </aside>
  );
}
