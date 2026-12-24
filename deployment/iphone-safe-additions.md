# Optional iPhone conveniences

This batch adds the low-disruption browsing and device-side parts of the 100-idea list. It does not implement all 100 proposals.

Implemented:

- 1–2: optional reachable browsing shortcuts and left/right thumb placement. The shortcut dock stays out of the shipping form and Depop Tools, which have their own task controls.
- 4–7: tap the current tab to scroll to the top, account-scoped recent pages/products, and manually applied packing/review/selling navigation presets.
- 8–10: useful filtered-catalog empty states, collapsible shipping tips, and search across already-loaded permitted pages, products and active orders.
- 11–15: sticky active order-filter chips, filter counts, saved/recent searches, optional typo tolerance for product words, and an optional availability filter. Complete item codes remain exact, including in mixed code/name searches.
- 18–19: quick quantity buttons within current availability and collapsible bundle-item cards, initially open. Existing quantity validation and submission paths remain in use.
- 61–63: optional order cards, column visibility choices and expandable item details. The initial table view and all original columns remain selected by default.
- 77/86: a read-only current-account indicator and shipping tips before the label form.
- 90, 97–98: optional on-demand catalog photos, stronger text/border contrast and simplified decorative backgrounds. Visual preferences also reach Depop Tools and its printer, without changing printed labels.
- Additional: an explicitly requested browser-storage estimate. It measures origin storage, not just labels, and is labelled as an estimate.

64 (sticky order references) already existed and is retained.

Safety properties:

- No database migrations, new backend permissions, new financial operations or automatic notifications.
- Histories contain only route names, product IDs or explicitly saved searches plus timestamps. They are scoped to the signed-in account, bounded to 12 entries and hidden after 30 days. Clear buttons affect only those convenience histories.
- Changing accounts clears the existing modal and loaded records as before. Search additionally restricts seller orders to the active seller ID and validates page suggestions against the current navigation.
- Device preferences are opt-in. Similar-spelling and availability filters start off; order cards/columns change only after selection; navigation presets require a click.
- Printing/export/completion logic is unchanged. High contrast and simplified decorations apply only on screen.

Verification includes pure matching/history/preference tests, isolated Safari full-workspace tests with fake accounts and zero mutation calls, bundled-label submission regression checks, and unchanged label-sheet checks with visual preferences enabled.
