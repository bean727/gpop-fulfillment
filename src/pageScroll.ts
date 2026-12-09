import { useEffect } from "react";
let locks = 0;
let restore: (() => void) | undefined;
/** Reference counted so closing one overlay never unlocks another overlay. */
export function lockPageScroll() {
  if (locks++ === 0) {
    const body = document.body,
      root = document.documentElement,
      x = window.scrollX,
      y = window.scrollY;
    const saved = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      overflow: body.style.overflow,
      overscroll: root.style.overscrollBehavior,
    };
    body.style.position = "fixed";
    body.style.top = -y + "px";
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";
    body.style.overflow = "hidden";
    root.style.overscrollBehavior = "none";
    restore = () => {
      Object.assign(body.style, {
        position: saved.position,
        top: saved.top,
        left: saved.left,
        right: saved.right,
        width: saved.width,
        overflow: saved.overflow,
      });
      root.style.overscrollBehavior = saved.overscroll;
      window.scrollTo({ left: x, top: y, behavior: "instant" });
    };
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--locks === 0) {
      restore?.();
      restore = undefined;
    }
  };
}
export function usePageScrollLock(enabled: boolean) {
  useEffect(() => (enabled ? lockPageScroll() : undefined), [enabled]);
}
