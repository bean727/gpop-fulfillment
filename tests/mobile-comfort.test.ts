import { expect, it } from "vitest";
import { keyboardVisible } from "../src/mobileComfort";
it("hides navigation only for an editing keyboard, not normal Safari toolbar resizing or zoom", () => {
  expect(keyboardVisible(844, 510, true)).toBe(true);
  expect(keyboardVisible(844, 770, true)).toBe(false);
  expect(keyboardVisible(844, 510, false)).toBe(false);
  expect(keyboardVisible(844, 510, true, 1.5)).toBe(false);
});
