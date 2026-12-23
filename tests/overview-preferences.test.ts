import { expect, it } from "vitest";
import {
  validOverviewPreferences,
  overviewCardNames,
} from "../src/OverviewSettings";
it("preserves defaults, accepts a chosen order, rejects unknown cards and keeps seller controls separate", () => {
  expect(validOverviewPreferences(null, true).cards).toEqual(
    overviewCardNames(true),
  );
  expect(
    validOverviewPreferences(
      {
        cards: [
          "Orders shipped",
          "Active sellers",
          "Active sellers",
          "Unknown",
        ],
        attentionOnly: true,
      },
      true,
    ),
  ).toEqual({
    cards: ["Orders shipped", "Active sellers"],
    attentionOnly: true,
  });
  expect(
    validOverviewPreferences(
      { cards: ["Payments to verify"], attentionOnly: true },
      false,
    ),
  ).toEqual({ cards: overviewCardNames(false), attentionOnly: false });
  expect(
    validOverviewPreferences({ cards: [] }, true).cards.length,
  ).toBeGreaterThan(0);
});
