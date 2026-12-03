import { useEffect, useRef, useState } from 'react';
import { ChatStream, IconButton, PendingChanges, PromptInput, type ChatMessage } from '@wiz/react';
import { bindCommentSubmit, useCommentContext } from './copilotBus';
import type { Route } from './router';
import { S } from './store/selectors';
import { useDb } from './store/store';
import { mockPatch } from './pages/review/shellDiff';
import { acceptPatch, applyPatch, hist, locateChange, patchShell, pendingItems, rejectPatch, shellUi } from './pages/review/shellStore';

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
  const pending = useCommentContext();
  const [running, setRunning] = useState(false);
  const [stopping, setStopping] = useState(false);
  const timer = useRef<number>();
  useDb();
  /** Shell 步当前事件；只读或锁定时不下发改动 */
  const eid = route.name === 'event' && route.sub === 'shell' ? route.eid : null;
  const outId = eid ? shellUi(eid).sel : '';
  const editable = !!eid && S.event(eid)?.flow.st.shell === 'review';
  const changes = eid ? pendingItems(shellUi(eid).docs[outId]) : [];
  const proposeChanges = () => {
    const h = editable ? hist(eid!, outId) : null;
    const patch = h && mockPatch(outId, h.doc);
    if (patch) applyPatch(eid!, patch);
  };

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
      if (next.type !== 'error') proposeChanges();
    }, REPLY_DELAY);
  };

  const send = (text: string) => {
    const t = text.trim();
    if ((!t && !pending) || running) return;
    const id = `${Date.now()}-u`;
    if (pending) {
      const comments = pending.request.comments;
      const content = [comments.map((c, i) => `${i + 1}. ${c.text}`).join('\n'), t].filter(Boolean).join('\n\n');
      setMessages(m => [...m, { id, type: 'user', props: { comments: comments.map(({ label, text }) => ({ label, text })), content } }]);
      respond(content, 1, `Received ${comments.length} comment${comments.length === 1 ? '' : 's'} on ${pending.outputLabel}. Checking the objects they point to.`);
      pending.finish();
    } else {
      setMessages((m) => [...m, { id, type: 'user', props: { content: t } }]);
      respond(t, 1);
    }
    setDraft('');
  };

  useEffect(() => bindCommentSubmit(() => send(draft)));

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

  const prompt = <PromptInput value={draft} onChange={setDraft} onSend={send} onStop={stop} running={running} stopping={stopping} runningText="Copilot is replying"
    placeholder="Ask Copilot" comments={pending?.request.comments} onRemoveComments={pending?.remove} />;

  return (
    <aside className="app-cop" aria-label="Copilot">
      <header className="app-cop__head">
        <span className="app-cop__title"><i className="wiz-logo-icon" aria-hidden="true" />Copilot</span>
        <span className="app-cop__acts">
          {/* New chat 按钮暂不提供 */}
          <IconButton size="compact" icon="ri-close-line" aria-label="Close Copilot" title="Close Copilot" onClick={onClose} />
        </span>
      </header>
      <ChatStream className="app-cop__stream" messages={messages}
        footer={changes.length
          ? <PendingChanges items={changes} input={prompt} onAccept={() => acceptPatch(eid!, outId)} onReject={() => rejectPatch(eid!, outId)}
              onLocate={(_, i) => { patchShell(eid!, { sel: outId }); locateChange(eid!, changes[i].anchor); }} />
          : prompt} />
    </aside>
  );
}
