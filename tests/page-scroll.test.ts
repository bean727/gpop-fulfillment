import { it, expect, vi, afterEach } from "vitest";
import { lockPageScroll } from "../src/pageScroll";
let release: (() => void)[] = [];
afterEach(() => {
  release.forEach((fn) => fn());
  release = [];
  vi.unstubAllGlobals();
});
function browser() {
  const body = {
      style: {
        position: "relative",
        top: "",
        left: "",
        right: "",
        width: "",
        overflow: "",
      },
    },
    root = { style: { overscrollBehavior: "auto" } };
  const scrollTo = vi.fn();
  vi.stubGlobal("document", { body, documentElement: root });
  vi.stubGlobal("window", { scrollX: 12, scrollY: 750, scrollTo });
  return { body, root, scrollTo };
}
it("keeps the page in place under an overlay and restores its prior styles and scroll position", () => {
  const { body, root, scrollTo } = browser();
  const close = lockPageScroll();
  release.push(close);
  expect(body.style.position).toBe("fixed");
  expect(body.style.top).toBe("-750px");
  expect(root.style.overscrollBehavior).toBe("none");
  close();
  expect(body.style).toEqual({
    position: "relative",
    top: "",
    left: "",
    right: "",
    width: "",
    overflow: "",
  });
  expect(root.style.overscrollBehavior).toBe("auto");
  expect(scrollTo).toHaveBeenCalledWith({
    left: 12,
    top: 750,
    behavior: "instant",
  });
  close();
  expect(scrollTo).toHaveBeenCalledTimes(1);
});
it("closing a nested dialog or menu does not release the remaining overlay lock", () => {
  const { body, scrollTo } = browser();
  const menu = lockPageScroll(),
    dialog = lockPageScroll();
  release.push(menu, dialog);
  menu();
  expect(body.style.position).toBe("fixed");
  expect(scrollTo).not.toHaveBeenCalled();
  dialog();
  expect(body.style.position).toBe("relative");
  expect(scrollTo).toHaveBeenCalledTimes(1);
});
