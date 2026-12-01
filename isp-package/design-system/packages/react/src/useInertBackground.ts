import { useLayoutEffect, type RefObject } from 'react';
import './useInertBackground.css';

let openCount = 0;

/**
 * 点击打开的浮层（菜单、下拉、选择面板）打开期间，背景内容不响应指针：没有 Hover、不能点击、滚轮不滚动背景。
 * 点背景任意处只关闭浮层（由各组件的外部点击处理），不会同时触发背景上的操作；Esc 与键盘操作不受影响。
 * refs 为打开期间仍可交互的元素（浮层本身，通常还有触发器）。悬停打开的浮层（Tooltip、Breadcrumb 同级切换）不使用。
 */
export function useInertBackground(open: boolean, ...refs: RefObject<HTMLElement | null>[]) {
  useLayoutEffect(() => {
    if (!open) return;
    const els = refs.map((r) => r.current).filter((el): el is HTMLElement => !!el);
    els.forEach((el) => el.classList.add('wiz-floating'));
    openCount += 1;
    document.documentElement.classList.add('wiz-bg-inert');
    return () => {
      els.forEach((el) => el.classList.remove('wiz-floating'));
      openCount = Math.max(0, openCount - 1);
      if (!openCount) document.documentElement.classList.remove('wiz-bg-inert');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
}
