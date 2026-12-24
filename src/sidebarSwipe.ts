import { useEffect } from "react";
import { phoneLayoutQuery } from "./mobileComfort";
export function sidebarSwipe(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  elapsed: number,
  open: boolean,
) {
  const dx = endX - startX,
    dy = endY - startY;
  if (
    elapsed > 700 ||
    Math.abs(dy) > 36 ||
    Math.abs(dx) < 72 ||
    Math.abs(dx) < Math.abs(dy) * 2.5
  )
    return null;
  if (open && dx < 0) return "close";
  // Keep the browser's outer-edge Back gesture intact.
  if (!open && startX >= 24 && startX <= 48 && dx > 0) return "open";
  return null;
}
export function useSidebarSwipe(
  open: boolean,
  setOpen: (open: boolean) => void,
) {
  useEffect(() => {
    let start: { x: number; y: number; time: number } | null = null;
    const begin = (event: TouchEvent) => {
      start = null;
      if (
        !matchMedia(phoneLayoutQuery).matches ||
        event.touches.length !== 1 ||
        document.documentElement.dataset.keyboardOpen === "true" ||
        document.querySelector(".overlay,dialog[open]")
      )
        return;
      const target = event.target;
      if (
        !(target instanceof Element) ||
        target.closest(
          'button,a,input,select,textarea,[contenteditable="true"],table,.table-wrap,.label-queue-progress,.depop-frame-host',
        )
      )
        return;
      const point = event.touches[0];
      if (
        open
          ? !target.closest("#workspace-navigation,.navigation-backdrop")
          : point.clientX < 24 || point.clientX > 48
      )
        return;
      start = { x: point.clientX, y: point.clientY, time: Date.now() };
    };
    const move = (event: TouchEvent) => {
      if (
        start &&
        (event.touches.length !== 1 ||
          Math.abs(event.touches[0].clientY - start.y) > 36)
      )
        start = null;
    };
    const end = (event: TouchEvent) => {
      const previous = start;
      start = null;
      if (!previous || event.changedTouches.length !== 1) return;
      const point = event.changedTouches[0];
      const action = sidebarSwipe(
        previous.x,
        previous.y,
        point.clientX,
        point.clientY,
        Date.now() - previous.time,
        open,
      );
      if (action) setOpen(action === "open");
    };
    const cancel = () => {
      start = null;
    };
    document.addEventListener("touchstart", begin, { passive: true });
    document.addEventListener("touchmove", move, { passive: true });
    document.addEventListener("touchend", end, { passive: true });
    document.addEventListener("touchcancel", cancel, { passive: true });
    return () => {
      document.removeEventListener("touchstart", begin);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("touchend", end);
      document.removeEventListener("touchcancel", cancel);
    };
  }, [open, setOpen]);
}
