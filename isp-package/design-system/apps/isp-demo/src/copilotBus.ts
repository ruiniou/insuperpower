/** 页面 → Copilot 的上下文通道：页面把一批批注投递进来，CopilotPanel 放进输入框作为待发送的上下文（中间态），用户可追加 Prompt 后一起发送 */
export interface CopilotComment { objectType: string; objectId: string; label: string; text: string }
/** 给 Copilot 的请求（目前为 mock）：只带对象 id 与意见，不带截图或 DOM */
export interface CopilotCommentRequest { eventId: string; step: 'shell'; output: string; comments: CopilotComment[] }
export interface CopilotInboxItem {
  /** 输入框里上下文 chip 的文字，如 3 comments · Table 14.1.3.1 */
  label: string;
  tags: string[];
  content: string;
  /** mock 回复文案 */
  reply: string;
  request: CopilotCommentRequest;
}

let inbox: CopilotInboxItem[] = [];
let last: CopilotCommentRequest | null = null;
const subs = new Set<() => void>();

export function sendToCopilot(item: CopilotInboxItem) {
  inbox.push(item);
  last = item.request;
  subs.forEach((f) => f());
}
export function takeCopilotInbox(): CopilotInboxItem[] { const out = inbox; inbox = []; return out; }
export function onCopilotInbox(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }
/** 最近一次发给 Copilot 的请求（测试与调试用） */
export const lastCopilotRequest = () => last;
export function resetCopilotInbox() { inbox = []; last = null; }
