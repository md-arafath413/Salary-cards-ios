# Plan: Instalments for any country, any lender (saved, not built)

Requested Dec 5, 2026. Build only when Arafath says "do all".

## Rules
- The Instalments page shows instalment plans only. Tabby Card and Tabby Cash move off it (they live in Accounts and Cards).
- Any active account can carry plans: a bank (ENBD, ADCB, any bank in any country), a credit card, a pay-later app, or a lender typed in by hand.
- Only active lenders appear. A plan on a closed account is hidden, but its history is kept.
- Each plan is in its lender's currency. Totals are per currency, plus an approximate home-currency total using the live FX rates.

## Plan types
- Card instalment (balance conversion, purchase EMI): added to that card's bill each month. Counted inside the card's balance, never on top of it.
- Pay-later split (Tabby, Tamara, Klarna, Afterpay…): fixed instalments, 2-weekly or monthly.
- Loan (personal, car, gold, education, home): EMI, interest rate, tenure, principal left. Debited from a chosen account.
- Other: free-form (a phone contract, school fees in terms).

## Page layout
- Top: glass bubble switch by country (only countries with plans) + "All".
- Summary card: active plans, left to pay, per month, interest and fees, debt-free date.
- Grouped by lender: lender header (logo initial, country flag, account ••last4), its plans below.
- Plan card: name, progress (n of N), next date and amount, left to pay; Slide to mark paid for plans you pay yourself. Card plans say "added to your card bill".

## + Add plan
1. Pick the lender from your active accounts in any country (banks, cards, pay later), or "Another lender" (name + country).
2. Plan type (filtered by lender: cards → card instalment; BNPL → split; banks → loan or card instalment).
3. Details: amount per instalment (or total + count), number of instalments, paid so far, first date, frequency, interest rate (optional), fees (optional), pay from (any active account).

## Payments and matching
- Marking paid, or a matching bank/SMS row (same amount ±1%, the lender's name, within 5 days of due), ticks the instalment off and links the row so it isn't counted as spending.
- Card instalments tick off automatically when the card statement shows the instalment line.
- Reminders use each plan's due date, in the lender's currency.

## Migration
- Existing ENBD card EMI → lender: UAE › Emirates NBD credit card ••7776, type card instalment.
- Existing Tamara/Tabby plans → lender: UAE › Pay later › Tamara/Tabby.
- Existing Indian loans/EMIs → lender: India › that bank.
- Nothing is lost; ids are kept.

## Look
- Every lender label chip on a plan card (Card EMI (Emirates NBD), Tamara, Tabby, ADCB…) uses one and the same colour — no green for Tamara and grey for ENBD. One neutral glass chip style for all lenders. (Requested Dec 5.)
