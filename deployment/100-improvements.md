# GPOP: 100 improvements

Original request: implement all 100 while warning before workflow changes.

Status: Pending = not implemented/verified. Existing = baseline verified. Implemented = code and tests complete; deployment tracked separately.

Workflow-sensitive features remain pending the user’s requested review; no defaults, balances, credits or report meanings are changed implicitly.

1. **Drag to reorder product photos, with the first becoming the cover** — Implemented and live in edf4521 (19 catalog/accessibility improvements).
2. **Crop or replace a photo already added to the product form** — Implemented and live in edf4521 (19 catalog/accessibility improvements).
3. **Select several product photos at once** — Implemented and live in edf4521 (19 catalog/accessibility improvements).
4. **Compress product photos while keeping them sharp** — Implemented and live in edf4521 (19 catalog/accessibility improvements).
5. **Remove photo backgrounds** — Excluded by latest user direction (background removal).
6. **Warn when a product photo looks blurry** — Implemented and live in edf4521 (19 catalog/accessibility improvements).
7. **Drag and drop photos onto the product form** — Implemented and live in edf4521 (19 catalog/accessibility improvements).
8. **Save unfinished product forms as drafts** — Implemented and live in edf4521 (19 catalog/accessibility improvements).
9. **Recover a product draft after closing the page** — Implemented and live in edf4521 (19 catalog/accessibility improvements).
10. **Duplicate a product to create a similar listing** — Implemented and live in edf4521 (19 catalog/accessibility improvements).
11. **Suggest categories based on the product name** — Implemented and live in edf4521 (19 catalog/accessibility improvements).
12. **Add category-specific product fields** — Implemented and live in edf4521 (19 catalog/accessibility improvements).
13. **Support product tags alongside categories** — Implemented and live in edf4521 (19 catalog/accessibility improvements).
14. **Edit multiple products' categories at once** — Implemented and live in edf4521 (19 catalog/accessibility improvements).
15. **Preview a product as sellers see it** — Implemented and live in edf4521 (19 catalog/accessibility improvements).
16. **Show products missing photos or important details** — Implemented and live in edf4521 (19 catalog/accessibility improvements).
17. **Detect possible duplicate products before saving** — Implemented and live in edf4521 (19 catalog/accessibility improvements).
18. **Preview all affected items before merging** — Pending.
19. **Offer a guarded undo period after merging** — Pending.
20. **Keep product edit history with previous names and photos** — Implemented and live in edf4521 (19 catalog/accessibility improvements).
21. **Favorites in the shipping product picker** — Implemented and published in 2de5d08; mobile browser test covers recovered bundles and link-only submission.
22. **Show recently selected shipping items per seller** — Implemented and published in 2de5d08; mobile browser test covers recovered bundles and link-only submission.
23. **Remember the seller's last-used shipping platform** — Implemented and published in 2de5d08; mobile browser test covers recovered bundles and link-only submission.
24. **Save frequently submitted bundles as presets** — Implemented and published in 2de5d08; mobile browser test covers recovered bundles and link-only submission.
25. **Duplicate a previous shipping submission** — Pending.
26. **Save unfinished shipping submissions as drafts** — Implemented and published in 2de5d08; mobile browser test covers recovered bundles and link-only submission.
27. **Warn before leaving an unsaved shipping form** — Implemented and published in 2de5d08; mobile browser test covers recovered bundles and link-only submission.
28. **Reorder items within a bundle** — Implemented and published in 2de5d08; mobile browser test covers recovered bundles and link-only submission.
29. **Show thumbnails beside selected shipping items** — Implemented and published in 2de5d08; mobile browser test covers recovered bundles and link-only submission.
30. **Show a final shipping-submission checklist** — Implemented and published in 2de5d08; mobile browser test covers recovered bundles and link-only submission.
31. **Detect previously submitted labels** — Pending.
32. **Identify the previous order containing a duplicate label** — Pending.
33. **Read tracking numbers from uploaded labels** — Pending.
34. **Read carriers from uploaded labels** — Pending.
35. **Warn when platform and uploaded label conflict** — Pending.
36. **Let sellers replace labels before fulfillment begins** — Pending.
37. **Let sellers request cancellation before packing** — Pending.
38. **Optional seller instructions per order** — Existing: seller notes in shipping step 4 and order details.
39. **Per-label upload progress** — Implemented and published in 2de5d08; mobile browser test covers recovered bundles and link-only submission.
40. **Retry only failed files during bulk upload** — Implemented and published in 2de5d08; mobile browser test covers recovered bundles and link-only submission.
41. **Clear fulfillment order timelines** — Existing: src/App.tsx viewOrder: order_status_history
42. **Filter orders by carrier** — Implemented and published in 26f404d; 287 tests and mobile saved-view checks passed.
43. **Filter orders by platform** — Implemented and published in 26f404d; 287 tests and mobile saved-view checks passed.
44. **Filter orders by credited or uncredited submission** — Implemented and published in 26f404d; 287 tests and mobile saved-view checks passed.
45. **Save frequently used order filters** — Implemented and published in 26f404d; 287 tests and mobile saved-view checks passed.
46. **Admin-only internal order notes** — Existing: src/App.tsx viewOrder: fulfillment_internal_notes internal notes
47. **Assign fulfillment orders to admins** — Pending.
48. **Optional urgent-order priority badges** — Pending.
49. **Highlight longest-waiting orders** — Implemented and published in 26f404d; 287 tests and mobile saved-view checks passed.
50. **Packing checklists for bundles** — Pending.
51. **Scan an item code to confirm packing** — Deferred: user excluded required packing scans; no required scan step will be added.
52. **Warn when a scanned item does not match** — Pending.
53. **Optional partial fulfillment** — Pending.
54. **Tracking links in order details** — Implemented and published in 26f404d; 287 tests and mobile saved-view checks passed.
55. **Seller order-problem reports** — Pending.
56. **Named Depop Tools work sessions** — Pending.
57. **Recover label sessions after a crash** — Pending.
58. **Imported-label thumbnail grid** — Pending.
59. **Drag labels into print order** — Pending.
60. **Optional complete PDF preview** — Deferred: user excluded required PDF preview; no forced preview step will be added.
61. **Separate shipping-label and report-page counts** — Implemented and published in 26f404d; 287 tests and mobile saved-view checks passed.
62. **Low-resolution label warnings** — Pending.
63. **Duplicate tracking-number detection within a batch** — Existing: trackDuplicates checks both source page identity and tracking number.
64. **Source order beside each imported GPOP label** — Existing: submitted labels carry the source order reference in the displayed filename.
65. **Explain automatic item matches** — Existing: matched rows explain whether tracking, address or date produced the match.
66. **Highlight uncertain item matches** — Existing: uncertain matches are marked Needs review with specific blockers.
67. **Remember confirmed matches** — Pending.
68. **Original and cropped label comparison** — Pending.
69. **Apply crop settings to similar pages** — Pending.
70. **Printer scale and alignment calibration page** — Implemented and published in 26f404d; 287 tests and mobile saved-view checks passed.
71. **Searchable print-batch numbers** — Pending.
72. **Show orders completed by a print batch** — Pending.
73. **Record reprints separately** — Pending.
74. **Reprint selected orders without changing completion** — Existing: Include closed orders allows reprints; completion RPC and weekly-sales identities preserve completed orders and deduplicate known exports.
75. **Unresolved-issues checklist before export** — Existing: Review unresolved and export warnings identify unmatched/review-needed labels.
76. **Seller account statements** — Implemented in account/report batch; current weekly sales definition remains unchanged; final verification and deployment pending.
77. **Credit and balance statement CSV exports** — Implemented in account/report batch; current weekly sales definition remains unchanged; final verification and deployment pending.
78. **Show orders using each credit purchase** — Pending.
79. **Optional pay-later spending limits** — Excluded by user: no spending limits.
80. **Optional outstanding-balance threshold notifications** — Pending.
81. **Preview admin balance changes** — Implemented in account/report batch; current weekly sales definition remains unchanged; final verification and deployment pending.
82. **Reviewable payment reminders** — Pending.
83. **Unpaid-balance aging** — Implemented in account/report batch; current weekly sales definition remains unchanged; final verification and deployment pending.
84. **Payment evidence linked to a request** — Pending.
85. **Duplicate-payment-evidence flags** — Pending.
86. **Admin action-only dashboard** — Implemented in account/report batch; current weekly sales definition remains unchanged; final verification and deployment pending.
87. **Customizable overview cards** — Implemented in account/report batch; current weekly sales definition remains unchanged; final verification and deployment pending.
88. **Report breakdown by platform** — Implemented in account/report batch; current weekly sales definition remains unchanged; final verification and deployment pending.
89. **Credited versus uncredited reports** — Implemented in account/report batch; current weekly sales definition remains unchanged; final verification and deployment pending.
90. **Separate label-export metrics from confirmed sales** — Implemented in account/report batch; current weekly sales definition remains unchanged; final verification and deployment pending.
91. **Optional returns and refunds with net-sales reporting** — Pending.
92. **Weekly report CSV exports** — Existing: src/WeeklyReports.tsx download CSV
93. **Per-seller frequently submitted products** — Implemented in account/report batch; current weekly sales definition remains unchanged; final verification and deployment pending.
94. **Submission-to-fulfillment time reporting** — Implemented in account/report batch; current weekly sales definition remains unchanged; final verification and deployment pending.
95. **Searchable important-admin-change history** — Implemented in account/report batch; current weekly sales definition remains unchanged; final verification and deployment pending.
96. **Optional Face ID/Touch ID sign-in using passkeys** — Excluded by user: no passkeys.
97. **Separate admin permissions** — Pending.
98. **View and revoke sign-in sessions** — Pending.
99. **Adjust text size and reduce animations** — Implemented and live in edf4521 (19 catalog/accessibility improvements).
100. **What's new panel** — Implemented and live in edf4521 (19 catalog/accessibility improvements).

Additional request: keep all saved accounts signed in across browser restarts, refreshing sessions on switching. Implemented and live: commit 529156d, persistent sessions with refresh on switching.

Additional request: exclude FedEx labels and log filename/page; implemented and live in 9b40cf5, including mixed-PDF completion safeguards.

Additional request: ending packing report includes Top sellers by sender address, ordered by matched units (bundle quantities included); unknown addresses are not guessed. Implemented and published in 1737705.

Additional request: six additional workspace themes, all supporting light/dark mode, previews, local persistence, cross-tab synchronization and palette synchronization with Depop Tools and the box printer. Implemented; mobile layout, text contrast and unchanged print ink verified.

Theme follow-up: each theme now has distinct typography, panel/control shapes, spacing, navigation, background treatments and data presentation. Original remains unchanged. Shared screen-only designs reach both tools; the label sheet keeps its existing typeface, dimensions and text across all themes. Verified seven distinct design signatures, both color modes, widths 320/390/820/1440, saved preferences and cross-tab updates.

iPhone follow-up: added Dr. Green Thumb with the regular app font, green lab textures and decorative leaf details. All eight themes checked in WebKit: 80 theme/mode/phone viewport combinations and 32 printer combinations. Checks cover tap targets >=44 CSS pixels, button text >=14 pixels, bottom labels >=12 pixels, form fields >=16 pixels, button contrast >=4.5:1 in the representative workspace, centered unclipped five-tab navigation, portrait/landscape, menu/dialog interaction and larger text. Short touch-screen landscape now uses the phone layout; embedded printer controls retain their larger targets even in a tall frame. Tests use isolated fixtures and do not create live orders.

Additional correction: category-based automatic product codes no longer fall back to P for original compound category names. Full catalog category mapping, next-code preview, server allocation under the existing catalog lock, and existing-code preservation tested. Migration 20261224020717 applied; live rolled-back checks returned B25, N31 and SC4 without leaving test products.

Photo backfill: 154 active unmerged products checked; 3 already have images and remain unchanged. 151 lack photos. Original listing/code links located, but public Depop pages return 403 and tested saved photo links return 404. No unverified photo associations were written; awaiting a usable source export or photo archive.
