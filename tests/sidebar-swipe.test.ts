import { expect, it } from "vitest";
import { sidebarSwipe } from "../src/sidebarSwipe";
it("opens from the narrow left-side zone, keeping browser Back and content swipes free", () => {
  expect(sidebarSwipe(32, 200, 150, 210, 250, false)).toBe("open");
  expect(sidebarSwipe(5, 200, 150, 210, 250, false)).toBeNull();
  expect(sidebarSwipe(100, 200, 250, 210, 250, false)).toBeNull();
});
it("ignores scrolling, short drags and long presses; closes leftward only when open", () => {
  expect(sidebarSwipe(32, 200, 150, 260, 250, false)).toBeNull();
  expect(sidebarSwipe(32, 200, 60, 210, 250, false)).toBeNull();
  expect(sidebarSwipe(32, 200, 150, 210, 1100, false)).toBeNull();
  expect(sidebarSwipe(240, 200, 80, 210, 250, true)).toBe("close");
  expect(sidebarSwipe(240, 200, 80, 210, 250, false)).toBeNull();
});
