import { expect, it } from "vitest";
import { validBookmarks } from "../src/navBookmarks";
it("preserves bookmark order while rejecting unknown and unauthorized pages", () => {
  expect(
    validBookmarks(
      ["Orders", "Admin", "Home", "Orders"],
      ["Home", "Orders"],
      ["Home"],
    ),
  ).toEqual(["Orders", "Home"]);
});
it("limits the bar to five items and restores defaults for empty or damaged settings", () => {
  expect(
    validBookmarks(
      ["1", "2", "3", "4", "5", "6"],
      ["1", "2", "3", "4", "5", "6"],
      ["1"],
    ),
  ).toEqual(["1", "2", "3", "4", "5"]);
  for (const value of [null, {}, [], ["Admin"]])
    expect(validBookmarks(value, ["Home"], ["Home"])).toEqual(["Home"]);
});
