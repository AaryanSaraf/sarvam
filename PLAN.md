# Plan: a money tracker you talk to

Name: **PaiSay** (not checked for availability). Track: Save More Money.

Say what you spent, in the language you'd say it in. Or point the camera at a bill. The app keeps your ledger, splits what's shared, and answers questions about your money out loud.

Modelled on [Rupya](https://rupya.site/): same kind of product and a similar design language, with our own name, logo, artwork, copy and code.

## What we take, and what we change

| Rupya today | Ours |
| --- | --- |
| Voice adds expenses only. Listens in English (India), understands common Hinglish | Voice adds, corrects, splits, settles and answers questions, in Indian languages and mixes of them |
| Speech recognition from the phone or browser, then an on-device parser | Saaras with live words on screen, then Sarvam-105B |
| No receipt scanning, no itemised splits | Photograph a bill or a UPI payment screenshot. For a shared bill, each person says what they had |
| Answers are charts, or a separate assistant app | Ask in the app and hear the answer |
| Month starts on salary day | Same idea, plus "safe to spend today" |
| Groups, balances, fewest payments, UPI QR, pay page for friends without the app | Same |
| Recurring bills, savings goals | Recurring bills yes. Goals only if time allows |
| Accounts and transfers | Same |
| Offline mode, Android app, assistant connectors | Left out |

The third row is what makes this a new take: **scan the bill, then everyone says what they ate.**

## The four things you can do

1. **Say it.** "Kal chai bees, auto ek sau bees cash." Words appear as you speak, then two draft cards. "Nahi, auto sau ka tha" fixes the draft. Save by tap or by saying so.
2. **Scan it.** Bill or payment screenshot in, draft out. Keep it as one expense, or split it by item.
3. **Split it.** "Hotel ka chaubees hazaar maine diya, Goa group mein sab mein barabar." Equal, exact amounts, percentages, shares, or by item from a scan. Settle with a UPI QR or link.
4. **Ask it.** "Is mahine khane pe kitna gaya?" The number on screen, the entries behind it, and a spoken answer.

Typing works everywhere speaking does, through the same path.

**Instant Split** (added 2026-12-26 at the user's request) is the shortest way in: one bill, one person talking, no group needed. Scan the bill, check what was read, say who had what along with any discount, tip or cashback, and see what each person owes. After every reply the app shows how each item is split and each person's amount, and all of it can be corrected by tapping. It asks out loud when something is unclear.

## Screens

- **Home:** spent this salary month, safe to spend today, bills due, recent entries. The mic is the main control on every screen.
- **Listening / Review:** live words, then draft cards to check.
- **Scan:** camera or upload, read items, "just me" or "split".
- **Entries:** search, filter, edit, delete.
- **Groups:** balances, expenses, settle up, invite link.
- **Insights:** spending by category and against last month.
- **Pay page:** public, for a friend who doesn't have the app.
- **Website:** the scrolling story, plus "Try it with a sample month" so a judge gets in without signing up.

## How it works

```
Browser mic ──PCM──> our server ──> Saaras realtime ──> live words
                                          │ final text
                                          v
                            Sarvam-105B: words -> list of actions
                                          │
                     Prism: category, with a probability
                                          │
                our code: checks, dates, sums ──> draft ──> you confirm ──> saved

Photo ──> Document AI Extract ──> our code checks the totals ──> same draft screen
Question ──> Sarvam-105B picks a query ──> our code runs it ──> Bulbul says it
```

**Rules the code follows**

- Models never do arithmetic. They return actions; our code computes, in whole paise.
- Nothing is saved until the person confirms. Every save can be undone.
- Model output is checked against a schema and against real ids. An unknown friend, group or date becomes a question, never a guess.
- If Prism isn't confident about a category, the card asks instead of picking.
- The API key stays on the server, which is why audio goes through it.
- Audio and photos are passed to Sarvam and not stored by us.

**Actions:** `add_entry`, `edit_draft`, `split_expense`, `claim_items`, `settle`, `ask`, `save`, `discard`, `clarify`.

| Sarvam product | Job | Price |
| --- | --- | --- |
| Saaras v4 realtime | Live words, primed with friends', groups' and shops' names | ₹0.49 a minute |
| Sarvam-105B | Words to actions | ₹10 in / ₹25 out per 1M tokens |
| Prism | Category, with confidence | ₹4 per 1M tokens in |
| Document AI Extract | Bills and payment screenshots | ₹1 a page |
| Bulbul v4 Flash | Spoken answers | ₹2 per 1,000 characters |

Pay-as-you-go allows 60 Sarvam-105B requests a minute across everyone, so each visitor gets a request limit and the app gets a daily spending cap.

## Stack

- **Web:** React, TypeScript, Vite, Tailwind. GSAP and Lenis for the website's scroll scenes. Installable on a phone.
- **Server:** Python, FastAPI. Sarvam's Python SDK covers all five products, and the old MVP's hard-won fixes for Document AI polling and Sarvam-105B's empty replies carry over.
- **Data:** Postgres.
- **Deploy:** one Docker container that serves both, on a host that keeps WebSockets open.
- **Sign-in:** none to start. You get a private guest ledger, and groups are joined by link. No email login in this version, so clearing browser data loses the ledger; the app will say so.

**Tables:** `users`, `entries`, `groups`, `members`, `expenses`, `expense_shares`, `bill_items`, `item_claims`, `settlements`, `recurring`, `drafts`.

```
web/src/     app, screens, components, voice, styles/tokens.css
server/      main, models, sarvam/ (speech, understand, categorise, bills, speak),
             money/ (split, balances, salary_month, queries), routes/
tests/       money, understanding (real phrases), api
```

## Design

### What Rupya's design does

Measured from its public website with `rea`, its stylesheets and the browser. The signed-in app isn't in those files, so app screens come from the site's own preview.

- **Colour:** warm near-black (`#0e0d0b`) with cream text (`#f4f0e8`). Almost everything is black, white or grey. One orange (`#f76e1e`) marks what's live: the cursor, today, the amount being heard. Green and red appear only on money.
- **Type:** a narrow serif (Instrument Serif) for headlines, up to 84px in the hero and 115px at its largest. Geist for everything else. Amounts are the biggest thing on every screen, tightly spaced.
- **Shape:** pill buttons at 36, 44 and 56px. Sheets with 28px corners. Thin lines instead of shadows.
- **App layout:** one big number at the top, a raised sheet below it, a floating tab bar with add and mic in the middle.
- **Website:** one long scroll through 31 days of a salary month. Each scene pins while you scroll; a real paper object (receipt, ticket, calendar page) turns into an entry on a phone.
- **Motion:** quick and settled. 150-250ms for controls, about 0.9s for scenes, a slight overshoot when paper lands. Built with GSAP ScrollTrigger and Lenis. It respects the reduced-motion setting.

### What ours keeps

Warm dark canvas and cream text, serif headlines, oversized amounts, one accent, pills and sheets, the floating bar, and a pinned-scroll website with physical objects.

### What makes it ours

| | Rupya | Ours |
| --- | --- | --- |
| Main object | 3D rupee sign | A live voice line that writes itself into a ledger |
| Website story | 31 days of a month | One day of talking: each scene opens with a spoken line in a different language |
| Accent | Orange | Turmeric yellow |
| Tab bar | Add and mic share the middle | The mic alone, larger. Scan and typing sit beside it |
| Scripts | Latin | Every script we listen in |
| Props | Their illustrations | Our own drawings: kirana slip, chai glass, thali bill |

The scripts matter: Geist has no Hindi or Tamil letters. We'd use **Anek** for text and amounts, since the family covers Latin and nine Indian scripts, and **Instrument Serif** for English headlines with **Tiro Devanagari** beside it. I'll confirm the licences before adding them.

Starting tokens, to be checked for contrast:

| Token | Dark | Light |
| --- | --- | --- |
| background | `#191713` | `#faf7f0` |
| well (top card) | `#0a0907` | `#fbe7b2` |
| sheet | `#1f1c18` | `#ffffff` |
| text | `#f3ede1` | `#17140f` |
| muted text | `#b3aa9b` | `#6a6256` |
| accent | `#f0b429` | `#8a5a00` |
| money in | `#45c486` | `#0f7a45` |
| money owed | `#ff7a70` | `#bf3128` |

I'll build Home, Listening and Review as working screens, plus the website's first scene, for you to approve before the rest.

## Order of work

Changed on 2026-12-26: the user asked for the screens first and voice on top. [docs/screens.md](docs/screens.md) lists the screens to match. Each step ends with something you can open and try.

1. **Clean slate.** Done.
2. **Theme, sidebar and Home,** on sample data, for the user to approve the look.
3. **Add entry, Entries and Accounts,** saved for real. This brings accounts and transfers into scope.
4. **Groups:** splitting, balances and settling up by hand.
5. **Analytics.**
6. **Test the risky part.** 30 real phrases in Hindi, Hinglish, Tamil, Telugu, Bengali, Marathi and English through Saaras and Sarvam-105B, and 5 real bills through Document AI. Record accuracy and waiting time.
   *Carried over from the old app: Sarvam-105B's thinking counts towards `max_tokens`, and the Starter plan refuses more than 4,096. Turn thinking off with `reasoning_effort="none"` on `/v2`, ask for one small thing at a time, and show the format with examples. Prism then checks each answer. `server/splits/understand.py` works this way.*
   *Gate: at least 27 of 30 phrases give the right amounts. Otherwise fix the prompt or simplify the actions before going on.*
7. **Say it.** Mic to saved entry, with corrections and typing.
   *This is the first version worth submitting.*
8. **Scan it.** Bills and payment screenshots.
9. **Split it by voice,** from a scanned bill. Pay page.
10. **Ask it.** Questions and spoken answers.
11. **Setup screens, Recurring, Goals and Categories,** only if there's time.
12. **Finish.** The scrolling website, sample month, phone testing, README, demo video.

If time runs out, cut in this order: later website scenes, recurring bills, Insights charts, percentage and share splits, pay page.

**Dates:** the hackathon page says updates close at 12 AM IST on Dec 30, so treat the night of **Dec 29** as the deadline. Commit every day from Dec 25 to 29 for the streak points.

## Done means

- On a phone, with no sign-up, someone can speak two expenses in Hinglish, fix one by voice and save both.
- A bill photo becomes items that add up to the printed total, or the app says they don't.
- Three phones can split that bill by voice, and the shares add up to the exact paisa.
- A spoken question gets a correct spoken answer.
- Mic refused, network lost, or Sarvam down: typing still adds an entry by hand.

## Needed from you

- Approve this plan.
- 5 photos of real bills and 2 or 3 UPI payment screenshots, with anything private covered.
- A hosting account for the live link. I'd use Railway or Render.
- Enough Sarvam credit. New accounts get ₹100.
