# Screens to match

What the reference app shows in a 9.5 minute desktop recording made on 2026-12-25. Times like `2:20` point into that recording, which stays out of this repo.

We match layout, flows and behaviour. Name, logo, artwork, wording and code are our own, so the wording below describes what a control does and isn't copy to reuse.

## Shell, on every signed-in screen

- **Sidebar**, 252px wide: logo, a white "add entry" pill with a mic button at its right end, then links in three groups. *Your money:* Home, Entries, Analytics. *Together:* Groups. *Plan:* Accounts, Recurring, Goals, Categories. The person's name and Settings sit at the bottom.
- **Top bar:** search on the left (`/` focuses it), status messages beside it, light/dark switch on the right.
- **Page pattern:** one very dark card at the top holds the page's main number. Everything else sits below it on the page background, usually as a wide column and a narrow one.
- **Loading:** grey placeholders in the shape of the card and rows.
- **Saving:** a small pill at the top says it's saving, then saved, with Undo for entries. Amounts roll to their new value.

## Screens

| Screen | Seen at | What's on it |
| --- | --- | --- |
| Setup 1: month start | 0:00 | Day picker, shortcuts for 1st, 25th and last day, a 31-step bar showing today, continue, skip |
| Setup 2: accounts | 0:24 | Running total, currency, account rows with "set balance", add buttons by type, then "add first entry" or "look around" |
| Add an account (dialog) | 0:42 | Name and balance on a card, 8 types, "count in the total" switch. Cards also get a colour, credit limit and statement day |
| Home | 2:33, 6:45 | Balance with a hide button, spent this month, a bar per day with today in the accent, money in, amount over. Wide column: recent entries, groups. Narrow column: accounts, recurring, spending ring, goals |
| Add entry (dialog) | 1:39, 2:20 | Expense, Income or Transfer. Amount (accepts sums like 120+45), note, recent categories, account, date, save, save and add another. Transfer swaps categories for from and to |
| Category picker | 2:21 | Slides up inside the dialog. Search, A to Z grid, "new". Some categories open to show brands. Picking one saves the entry when an amount is set |
| Discard check | 2:11 | Asked when closing with unsaved input |
| Date picker | 4:45 | Today, yesterday, calendar, time |
| Entries | 6:41 | Month total and count, search. Entries by day with a day total and select circles. Filters: type, period, category, account |
| Analytics | 6:37, 8:55 | Running total as a line, with the value under the cursor. Month, 3 months, 6 months, year, custom dates. Daily average, money in, amount over. By category, last 7 days, biggest expenses, by account, goals |
| Groups | 2:56, 8:25 | Total you get back or owe, group rows with faces and balance, start a group, prompt to add a UPI ID |
| New group | 3:00 | Type, name with suggestions, people added by name without needing the app |
| Invite (dialog) | 3:28 | Group link, a personal link for each person who hasn't joined, WhatsApp, reset link |
| Group | 3:35, 6:33 | Your balance and who it's with, add expense. Tabs: Expenses, Settle up, Totals. Narrow column: who pays whom, simplify debts switch, recent changes |
| Group expense (dialog) | 3:52, 5:52 | Amount, category, description, paid by, split, each person's share live under their face, account, date, your own category, cashback |
| How it's split | 3:55 | Equally (tap a face to leave someone out), amounts, percent (drag a bar or type), shares (plus and minus) |
| Loan (dialog) | 4:03 | Who lent to whom, account, date |
| Settle up | 5:14 | Each debt with show QR, remind and record. A red or green bar per person |
| Record a payment (dialog) | 5:22 | Amount with "all" and "half", account, date and method |
| Accounts | 2:50, 8:24 | Total, accounts by kind, edit |
| Recurring | 6:52 | Common services to pick from, or add your own |
| Goals | 6:57 | Empty state, then a 3-step dialog: what, how much, by when, with a monthly amount |
| Goal | 7:50 | Saved so far, bars towards the target, put money aside, mark as bought, month by month |

## Money rules seen in the numbers

Worked out from the recording and checked against its figures.

- **Spent counts only your share.** ₹67 of groceries plus a ₹110 share of a ₹1,000 bill shows ₹177.
- **Cashback comes off before the split.** ₹1,000 less ₹560 leaves ₹440, so ₹110 each for four people.
- **Accounts move by the full payment.** Cash went from ₹1,433 to ₹925: down ₹68 and ₹1,000, up ₹560.
- **Loans aren't spending.** They only change balances.
- **Balance includes what friends owe you.** ₹925 + ₹3,500 + ₹398 = ₹4,823.
- **Daily average** is spent so far divided by days so far.
- **A goal's monthly amount** counts the current month too: ₹80,000 over "6 months" is 7 payments of ₹11,429.

## Measurements

CSS pixels, from a 1436px wide window. Colours come from compressed video, so treat them as close, not exact.

| Part | Size |
| --- | --- |
| Page padding | 32 |
| Top card corners | 28 |
| Sidebar row | 44 high, 46 apart |
| Main buttons | 48 high, full pill |
| Search | 300 × 44 |
| Entry icon | 42 square |
| Home columns | about 629 and 433 |
| Dialog | 541 wide |

| Colour | Reference | Ours |
| --- | --- | --- |
| Page | `#191919` | `background` |
| Top card | `#030303` | `well` |
| Raised parts | `#2a2a2a` | `raised` |
| Main button | `#f5f5f5` with dark text | `text` on `background` |
| Accent | `#f76e1e` | `accent` |

## Not in the recording

- Phone layout. We need it: our app is checked at phone size.
- Opening, editing and deleting an entry.
- The mic flow.
- Settings, Categories and search results.
- Light theme.
- UPI QR, reminders and what someone sees after opening an invite link.
- Setting up a recurring payment.
- Sign-up. We don't have accounts to sign up for, so we don't need it.
