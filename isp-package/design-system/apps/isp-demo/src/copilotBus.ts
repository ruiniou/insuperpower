import { useSyncExternalStore } from 'react';

export interface CopilotComment { objectType: string; objectId: string; label: string; text: string }
export interface CopilotCommentRequest { eventId: string; step: 'shell'; output: string; comments: CopilotComment[] }
export interface CommentContext {
  request: CopilotCommentRequest;
  outputLabel: string;
  remove: () => void;
  finish: () => void;
}
let context: CommentContext | null = null;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const useCommentContext = () => useSyncExternalStore(subscribe, () => context);
export function publishComments(next: CommentContext | null) {
  context = next;
  listeners.forEach(fn => fn());
}
let submit: (() => void) | undefined;
export function bindCommentSubmit(fn: () => void) {
  submit = fn;
  return () => { if (submit === fn) submit = undefined; };
}
export const submitComments = () => submit?.();
