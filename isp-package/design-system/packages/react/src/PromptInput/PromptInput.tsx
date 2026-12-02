import {
  useCallback, useLayoutEffect, useRef, useState,
  type ChangeEvent, type HTMLAttributes, type KeyboardEvent,
} from 'react';
import { cx } from '../cx';
import { AIAttachmentThumbnail } from '../AIAttachmentThumbnail/AIAttachmentThumbnail';
import { AttachedItemsChips } from '../AttachedItemsChips/AttachedItemsChips';
import { CommentSummary, type CommentSnapshot } from '../UserChat/CommentSummary';
import './PromptInput.css';

/** 单行行高 20（Body 1：14px），8 行 = 160px；与 CSS 的 --wiz-prompt-line 一致 */
const LINE_HEIGHT = 20;
/** 带入口、无附件时输入区最小高度：2 行，整框总高 108 */
const MIN_AREA_HEIGHT = 2 * LINE_HEIGHT;

export interface PromptAttachment {
  id: string;
  name: string;
  /** 缩略图地址 */
  src?: string;
  /** uploading 时缩略图置灰并显示转圈，发送键禁用 */
  status?: 'ready' | 'uploading';
}

/** 引用的上下文（如页面上圈选的批注）：以 Attached Items Chips 排在文字上方，可移除；有上下文时不写文字也能发送 */
export interface PromptContextItem {
  id: string;
  label: string;
  /** ri 类名，默认 ri-chat-3-line */
  icon?: string;
  /** 悬停说明，如上下文的完整内容 */
  title?: string;
}

/**
 * 预览用的强制状态：Figma 的 Hover、Focused。其余 Figma 状态由 props 推导：
 * Default = 无内容；Filled = 有内容；Running = running；Stopping = stopping；
 * Extra States = disabled；Max Height = 内容超过 maxRows 行；With Attachments = attachments 非空。
 */
export type PromptInputPreviewState = 'hover' | 'focused';

export interface PromptInputProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'children' | 'defaultValue'> {
  /** 受控值；不传则内部自管（配合 defaultValue） */
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** 发送：Enter（Shift+Enter 换行）或点击发送键。受控时由调用方清空 value 与附件 */
  onSend?: (value: string, attachments: PromptAttachment[]) => void;
  /** 停止：running 时点击停止键 */
  onStop?: () => void;
  /** 运行中：整框收成一行状态条 + 停止键 */
  running?: boolean;
  /** 运行中状态条文字 */
  runningText?: string;
  /** 停止中：恢复输入框外观，停止键置灰不可点 */
  stopping?: boolean;
  /** 只读（如历史会话）：整框置灰、不可输入 */
  disabled?: boolean;
  /** 空值提示；不传显示「Type a prompt or press @ for commands」 */
  placeholder?: string;
  /** disabled 时的提示 */
  disabledPlaceholder?: string;
  attachments?: PromptAttachment[];
  comments?: CommentSnapshot[];
  onRemoveComments?: () => void;
  contextItems?: PromptContextItem[];
  onRemoveContext?: (id: string) => void;
  /** 附件上限，默认 5；达到上限后附件入口禁用 */
  maxAttachments?: number;
  /** 点击回形针；文件选择由调用方完成 */
  onAttach?: () => void;
  onRemoveAttachment?: (id: string) => void;
  onPreviewAttachment?: (id: string) => void;
  /** 点击 @ 入口；菜单由调用方渲染 */
  onMention?: () => void;
  /** 最大行数，默认 8；超出后框内滚动，输入框不再变高 */
  maxRows?: number;
  previewState?: PromptInputPreviewState;
}

export function PromptInput({
  value: valueProp, defaultValue = '', onChange, onSend, onStop,
  running = false, runningText = 'AI analysis in progress', stopping = false, disabled = false,
  placeholder, disabledPlaceholder = 'Historical session is read-only',
  attachments = [], comments = [], onRemoveComments, contextItems = [], onRemoveContext, maxAttachments = 5, onAttach, onRemoveAttachment, onPreviewAttachment, onMention,
  maxRows = 8, previewState, className, ...rest
}: PromptInputProps) {
  const [inner, setInner] = useState(defaultValue);
  const controlled = valueProp !== undefined;
  const value = controlled ? valueProp : inner;
  const ref = useRef<HTMLTextAreaElement>(null);
  const hasContext = contextItems.length > 0 || comments.length > 0;
  const hasAttachments = attachments.length > 0 || hasContext;
  const uploading = attachments.some((a) => a.status === 'uploading');
  const canSend = !disabled && !stopping && !uploading && (value.trim().length > 0 || hasAttachments);
  const maxHeight = maxRows * LINE_HEIGHT;
  // 回形针、@ 只在传入对应回调时显示；两者都没有且无附件时为单行布局（文字区与发送键同一行）
  const hasTools = Boolean(onAttach || onMention);
  const inline = !hasTools && !hasAttachments;
  // 默认提示含 @ 引导，仅在 @ 可用时显示；否则用纯文字占位
  const ph = placeholder ?? (onMention ? undefined : 'Type a prompt');
  const showRunning = running && !stopping && !disabled;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    const min = hasAttachments || inline ? LINE_HEIGHT : MIN_AREA_HEIGHT;
    el.style.height = `${Math.min(Math.max(el.scrollHeight, min), maxHeight)}px`;
  }, [value, hasAttachments, inline, maxHeight, showRunning]);

  const set = useCallback((v: string) => {
    if (!controlled) setInner(v);
    onChange?.(v);
  }, [controlled, onChange]);

  const send = () => {
    if (!canSend) return;
    onSend?.(value.trim(), attachments);
    if (!controlled) setInner('');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  const status = disabled ? 'disabled' : stopping ? 'stopping' : showRunning ? 'running' : 'idle';
  const classes = cx(
    'wiz-prompt', `wiz-prompt--${status}`, inline && 'wiz-prompt--inline',
    previewState === 'hover' && 'is-hover', previewState === 'focused' && 'is-focused',
    className,
  );

  if (showRunning) {
    return (
      <div {...rest} className={classes}>
        <div className="wiz-prompt__running">
          <span className="wiz-prompt__running-text" role="status">{runningText}</span>
          <button type="button" className="wiz-prompt__round wiz-prompt__stop is-running" aria-label="Stop" onClick={onStop}>
            <span className="wiz-prompt__square" />
          </button>
        </div>
      </div>
    );
  }

  const canAddMore = !disabled && attachments.length < maxAttachments;
  const empty = value.length === 0;
  return (
    <div {...rest} className={classes}>
      {hasContext && (
        <div className="wiz-prompt__context">
          {comments.length > 0 && <CommentSummary comments={comments} onRemove={onRemoveComments} />}
          {contextItems.map((c) => (
            <AttachedItemsChips key={c.id} itemName={c.label} icon={c.icon ?? 'ri-chat-3-line'} title={c.title} onRemove={() => onRemoveContext?.(c.id)} />
          ))}
        </div>
      )}
      {attachments.length > 0 && (
        <div className="wiz-prompt__attachments">
          {attachments.map((a, i) => (
            <AIAttachmentThumbnail
              key={a.id} name={a.name} src={a.src} order={i + 1}
              state={a.status === 'uploading' ? 'uploading' : 'default'}
              onRemove={() => onRemoveAttachment?.(a.id)}
              onPreview={() => onPreviewAttachment?.(a.id)}
            />
          ))}
        </div>
      )}
      <div className={cx('wiz-prompt__area', hasAttachments && 'has-attachments')}>
        <textarea
          ref={ref}
          className="wiz-prompt__textarea"
          rows={1}
          value={value}
          disabled={disabled}
          aria-label="Prompt"
          placeholder={disabled ? disabledPlaceholder : ph}
          onChange={(e: ChangeEvent<HTMLTextAreaElement>) => set(e.target.value)}
          onKeyDown={onKeyDown}
        />
        {empty && !disabled && ph === undefined && (
          <div className="wiz-prompt__hint" aria-hidden="true">
            <span>Type a prompt or press</span>
            <span className="wiz-prompt__kbd"><i className="ri-at-line" /></span>
            <span>for commands</span>
          </div>
        )}
      </div>
      <div className="wiz-prompt__actions">
        {hasTools && <div className="wiz-prompt__tools">
          {onAttach && <button
            type="button" className="wiz-prompt__round wiz-prompt__tool" disabled={!canAddMore}
            aria-label={canAddMore ? 'Upload image' : 'Maximum attachments reached'} onClick={onAttach}
          ><i className="ri-attachment-2" aria-hidden="true" /></button>}
          {onMention && <button
            type="button" className="wiz-prompt__round wiz-prompt__tool" disabled={disabled}
            aria-label="Mention scope or table" onClick={onMention}
          ><i className="ri-at-line" aria-hidden="true" /></button>}
        </div>}
        {stopping ? (
          <button type="button" className="wiz-prompt__round wiz-prompt__stop is-stopping" disabled aria-label="Stopping">
            <span className="wiz-prompt__square" />
          </button>
        ) : (
          <button
            type="button" className={cx('wiz-prompt__round wiz-prompt__send', canSend && 'is-ready')}
            disabled={!canSend} aria-label="Send" onClick={send}
          ><i className="ri-arrow-up-line" aria-hidden="true" /></button>
        )}
      </div>
    </div>
  );
}
