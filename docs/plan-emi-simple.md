# Plan: simple EMI page (saved, not built) — requested Dec 5, 2026

Goal: readable at a glance. No paragraphs. One number per line.

## Names
- Home card: "Credit Card – Emirates NBD Bank".
- EMI page lender: "Emirates NBD Credit Card ••7776" everywhere (header, Next due, Accounts › Bank EMI).

## Top (one card)
- Big: total left to pay — "AED 5,436 left"
- Small line: "AED 766 a month · next 6 Dec"
- Nothing else (drop "Active plans" count and the long next-due text).

## Each plan = one compact row
- Left: lender initial bubble.
- Middle: plan name (one line, cut with …) and under it "16/24 · next 6 Dec".
- Right: amount per instalment, bold.
- A thin progress bar under the row.
- No chips, no "still to pay / principal left / added to your card bill" sentence on the list.

## Grouping
- Small header per lender: "Emirates NBD Credit Card ••7776" · "Tamara". No "UAE · Bank EMI · 1 running" line.
- Country switch only when plans exist in 2+ countries.

## Tap a plan → sheet with details
- Big "AED 5,494 left", progress ring "16 of 24".
- Three facts as label/value pairs: Each month · Next · Ends.
- Principal left / fee only if they exist, as one pair each.
- Actions: Slide to mark paid (not for card plans), Edit, Delete. Undo goes in a toast after marking paid instead of a permanent button.

## Bottom
- One "+ Add plan" button.

# Also saved Dec 5: swipe the page, not just the tab bar
- Every tab switch in Pocket works two ways: tap the tab, or swipe the page content left/right (like the Accounts country switch and Activity).
- Includes: Emirates NBD page Current Account ↔ Credit Card, Tabby Card ↔ Tabby Cash, India bank pages, Statements download range, any other segmented switch.
- The page follows the finger while swiping and the tab's glass bubble moves with it; a short swipe springs back.
- Vertical scrolling stays normal (only a clearly sideways swipe switches).
