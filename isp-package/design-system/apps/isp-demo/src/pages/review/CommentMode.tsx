import { useEffect, useLayoutEffect, useReducer, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { Button, IconButton, useEdgeFit } from '@wiz/react';

/** Comment 模式：圈选 Shell 画布与右侧工作区的对象，在对象旁的气泡里逐条写意见，攒齐后一次发给 Copilot（handoff 21，ds-5.0 §1.11） */
export type CmType = 'title' | 'column' | 'row' | 'footnote' | 'reviewPoint' | 'specField' | 'sapPara';
export interface CmDraft { objectType: CmType; objectId: string; label: string; text: string }
/** 对象的批注状态：n 为已添加意见的序号（从 1 起）；on 为气泡正在为它打开 */
export type CmMark = { n?: number; on: boolean } | undefined;
export type CmMarks = (type: CmType, id: string) => CmMark;

/** 可选对象的标记属性：类型、模型 id、给人看的路径；已添加时带序号（画布与面板据此画序号气泡） */
export const cmAttrs = (marks: CmMarks | undefined, type: CmType, id: string, label: string) => {
  const m = marks?.(type, id);
  return { 'data-cm': type, 'data-cm-id': id, 'data-cm-label': label, 'data-cm-n': m?.n, 'data-cm-on': m?.on || undefined };
};

const keyOf = (t: string, id: string) => t + ':' + id;
export const cmSelector = (type: string, id: string) => `[data-cm="${type}"][data-cm-id="${CSS.escape(id)}"]`;

/** 批注光标：22px 品牌蓝实心气泡、白色描边，热点在左下角的尖。颜色取运行时 Token，不写色值 */
function cursorOf(el: Element): string {
  const cs = getComputedStyle(el);
  const c = cs.getPropertyValue('--wiz-color-primary').trim();
  const w = cs.getPropertyValue('--wiz-main-white').trim();
  if (!c || !w) return 'crosshair';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="-1 -1 26 26"><path fill="${c}" stroke="${w}" stroke-width="1.8" stroke-linejoin="round" d="M7.29 20.82 2 22l1.18-5.29A10 10 0 1 1 7.29 20.82Z"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 3 19, crosshair`;
}

/** 正在编辑的气泡：对象、点击位置相对对象左缘的偏移、输入中的文字 */
interface Open { objectType: CmType; objectId: string; label: string; dx: number; text: string }

/** 模式开关、已添加的意见与气泡。意见按输出分开保存，关闭模式不清空 */
export function useCommentMode(root: RefObject<HTMLElement>, outId: string, onEnter: () => void) {
  const [on, setOn] = useState(false);
  const [all, setAll] = useState<Record<string, CmDraft[]>>({});
  const [open, setOpen] = useState<Open | null>(null);
  const drafts = all[outId] ?? [];
  const setDrafts = (f: (d: CmDraft[]) => CmDraft[]) => setAll((cur) => ({ ...cur, [outId]: f(cur[outId] ?? []) }));
  const enter = useRef(onEnter);
  enter.current = onEnter;
  const draftsRef = useRef(drafts);
  draftsRef.current = drafts;
  const openRef = useRef(open);
  openRef.current = open;

  const setMode = (v: boolean) => { if (v && !on) enter.current(); if (!v) setOpen(null); setOn(v); };
  useEffect(() => { setOpen(null); }, [outId]);

  // 捕获阶段拦截：模式中点选对象只打开它的气泡，不触发原来的选中、编辑、展开；纸面上的其他点击一并拦下
  useEffect(() => {
    if (!on) return;
    const el = root.current;
    if (el) el.style.setProperty('--rv-cm-cursor', cursorOf(el));
    const click = (ev: MouseEvent) => {
      const t = ev.target as Element | null;
      if (!t || t.closest('.rv-cmb, .rv-cmbar')) return;
      const item = el?.contains(t) ? t.closest<HTMLElement>('[data-cm]') : null;
      const inPaper = !!el?.contains(t) && !!t.closest('.rv-paper');
      if (!item) {
        if (openRef.current) setOpen(null); // 点别处：放弃正在写的气泡
        if (inPaper) { ev.preventDefault(); ev.stopPropagation(); }
        return;
      }
      ev.preventDefault();
      ev.stopPropagation();
      const type = item.dataset.cm as CmType, id = item.dataset.cmId ?? '';
      const had = draftsRef.current.find((d) => d.objectType === type && d.objectId === id);
      const r = item.getBoundingClientRect();
      setOpen({ objectType: type, objectId: id, label: item.dataset.cmLabel ?? '', dx: Math.max(0, Math.min(ev.clientX - r.left, r.width)), text: had?.text ?? '' });
    };
    // Esc 分两层：气泡自己处理（先关气泡），这里只在没有气泡时退出模式
    const key = (ev: globalThis.KeyboardEvent) => { if (ev.key === 'Escape' && !ev.defaultPrevented) { if (openRef.current) setOpen(null); else setOn(false); } };
    document.addEventListener('click', click, true);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('click', click, true); document.removeEventListener('keydown', key); el?.style.removeProperty('--rv-cm-cursor'); };
  }, [on, root, outId]);

  const marks: CmMarks = (type, id) => {
    if (!on) return undefined;
    const i = drafts.findIndex((d) => d.objectType === type && d.objectId === id);
    const isOpen = !!open && open.objectType === type && open.objectId === id;
    return i < 0 && !isOpen ? undefined : { n: i < 0 ? undefined : i + 1, on: isOpen };
  };
  /** 保存气泡：已有则改文字，否则追加到末尾 */
  const save = () => {
    const o = openRef.current;
    if (!o || !o.text.trim()) return;
    const k = keyOf(o.objectType, o.objectId);
    setDrafts((cur) => (cur.some((d) => keyOf(d.objectType, d.objectId) === k)
      ? cur.map((d) => (keyOf(d.objectType, d.objectId) === k ? { ...d, text: o.text.trim() } : d))
      : [...cur, { objectType: o.objectType, objectId: o.objectId, label: o.label, text: o.text.trim() }]));
    setOpen(null);
  };
  const remove = () => {
    const o = openRef.current;
    if (!o) return;
    setDrafts((cur) => cur.filter((d) => !(d.objectType === o.objectType && d.objectId === o.objectId)));
    setOpen(null);
  };
  const openIndex = open ? drafts.findIndex((d) => d.objectType === open.objectType && d.objectId === open.objectId) : -1;
  return {
    on, toggle: () => setMode(!on), close: () => setMode(false), drafts, marks, open, openIndex,
    setText: (text: string) => setOpen((o) => (o ? { ...o, text } : o)),
    cancel: () => setOpen(null), save, remove,
    clear: () => { setDrafts(() => []); setOpen(null); },
  };
}
export type CommentMode = ReturnType<typeof useCommentMode>;

/** 气泡里的多行输入：从 1 行起自动长高，上限由 CSS max-height 控制（4 行），超出内部滚动 */
function GrowText({ value, label, onChange, onKeyDown }: { value: string; label: string; onChange: (v: string) => void; onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const el = ref.current; if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, []);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = el.scrollHeight + (el.offsetHeight - el.clientHeight) + 'px';
  }, [value]);
  return <textarea ref={ref} rows={1} className="rv-cmb__in" aria-label={label} placeholder="Comment" value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown} />;
}

/** 对象旁的输入气泡：锚在对象下方、点击位置处；随滚动跟随对象，边缘检测翻转 / 平移。Enter 保存，Shift+Enter 换行，Esc 关闭 */
export function CommentBubble({ cm, root }: { cm: CommentMode; root: RefObject<HTMLElement> }) {
  const { open } = cm;
  const pop = useRef<HTMLDivElement>(null);
  const [, tick] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    if (!open) return;
    window.addEventListener('scroll', tick, true);
    window.addEventListener('resize', tick);
    return () => { window.removeEventListener('scroll', tick, true); window.removeEventListener('resize', tick); };
  }, [open]);
  const target = open ? root.current?.querySelector<HTMLElement>(cmSelector(open.objectType, open.objectId)) : null;
  // 对象已不在页面上（如右侧切换了页签）：关闭气泡
  useEffect(() => { if (open && !target) cm.cancel(); });
  useEdgeFit(pop, !!open && !!target);
  if (!open || !target) return null;
  const r = target.getBoundingClientRect();
  const existing = cm.openIndex >= 0;
  const key = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); cm.save(); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cm.cancel(); }
  };
  return (
    <div className="rv-cmb-anchor" style={{ top: r.top, left: r.left, width: r.width, height: r.height }}>
      <div ref={pop} className="rv-cmb" role="dialog" aria-label={existing ? `Comment ${cm.openIndex + 1}` : 'New comment'}
        style={{ left: Math.min(open.dx, Math.max(0, r.width - 24)) }}>
        <div className="rv-cmb__head">
          <span className="rv-cmb__anchor" title={open.label}>{existing && <b>{cm.openIndex + 1}</b>}{open.label}</span>
          <IconButton size="medium" className="rv-hang-end" icon="ri-close-line" aria-label="Close" title="Close" onClick={cm.cancel} />
        </div>
        <GrowText value={open.text} label={`Comment on ${open.label}`} onChange={cm.setText} onKeyDown={key} />
        <div className="rv-cmb__foot">
          {existing && <IconButton size="small" className="rv-cmb__del" icon="ri-delete-bin-line" aria-label={`Delete comment ${cm.openIndex + 1}`} title="Delete" onClick={cm.remove} />}
          <span className="rv-cmb__spacer" />
          <Button variant="primary" size="small" status={open.text.trim() ? 'default' : 'disable'} onClick={cm.save}>{existing ? 'Save' : 'Add'}</Button>
        </div>
      </div>
    </div>
  );
}

/** 底部浮条：只管计数、清空、退出与加入 Copilot；至少 1 条意见时出现。次要操作用图标按钮 */
export function CommentBar({ cm, onSend }: { cm: CommentMode; onSend: () => void }) {
  const n = cm.drafts.length;
  if (!cm.on || !n) return null;
  return (
    <div className="rv-cmbar" role="toolbar" aria-label="Comments">
      <span className="rv-cmbar__count"><span className="rv-cm-pin" aria-hidden="true">{n}</span>{n === 1 ? '1 comment' : `${n} comments`}</span>
      <span className="rv-cmbar__acts">
        <IconButton size="medium" icon="ri-delete-bin-line" aria-label="Clear all comments" title="Clear all" onClick={cm.clear} />
        <IconButton size="medium" icon="ri-close-line" aria-label="Exit Comment mode" title="Exit" onClick={cm.close} />
        <span className="rv-cmbar__sep" aria-hidden="true" />
        <Button variant="primary" size="small" onClick={onSend}>Add to Copilot</Button>
      </span>
    </div>
  );
}
