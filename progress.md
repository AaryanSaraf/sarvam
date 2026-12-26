# Progress

**Last Updated:** 2026-12-26
**Deadline:** the night of Dec 29 (the hackathon page says updates close at 12 AM IST on Dec 30)

## Current State

- **Active feature:** feat-014, Instant Split. Built and tested with live Sarvam calls. The user is trying it on localhost, then it gets deployed.
- **Waiting for the user:** approval of the look in feat-003 (Home still runs on `web/src/sample.ts`).
- **Works now:** Instant Split at `/split`, Home at phone and desktop size in both themes, guest ledgers, a health check, and the container. Every other screen shows "This screen isn't built yet".

## Instant Split: live results

| What | Result on 2026-12-26 |
| --- | --- |
| `./init.sh live` | Passes. 60 of 60 sentences, half of them within 0.6s, slowest 1.4s |
| Sentences not seen before, on three real bills | 67 of 73 right the first time (21/25, 24/24, 22/24) |
| Real receipt photos | 198 of the 201 that list dishes add up. About 4s each |
| Photo to finished split, in the browser | Right on two real Indian bills, 14 and 8 lines |

The 60 sentences are the ones we tuned on, so 67 of 73 is the more honest number. Most of those misses were fixed afterwards.

The receipts are in `~/Desktop/reference/large-receipt-image-dataset-SRD` and aren't ours to publish. Reading one costs about Rs 1. Of the three that don't add up, two don't on paper either, and one had its total misread. Six more are card slips with no dishes, and the app says so.

**Known misses**

- "I'll pay for Tara's burger" is noted as Tara having it.
- Percentages for some and "we split the rest" in one sentence can come out wrong.
- "He" right after two people were named ("Rahul had the biryani and Karan the dal", then "he had two naan") is a guess. It shows on screen but isn't asked about.
- Sarvam-105B gives slightly different answers to the same sentence, even at temperature 0. Repeat a sentence several times before calling it fixed.
- Each sentence takes about 1.3 calls to Sarvam-105B and 2.5 to Prism. On pay as you go that's about 45 sentences a minute across everyone.

**Not tested:** a real person's voice, a noisy room, a real phone.

## What's Next

1. feat-014: fix whatever the user finds on localhost.
2. feat-009: the live link. It needs per-visitor limits and a daily spending cap, and phones only allow the microphone over HTTPS.
3. feat-010: Add entry, Entries and Accounts, saved in Postgres. Home then drops the sample data.
4. feat-011: Groups. feat-002, 005 and 006 can reuse much of `server/sarvam` and `server/splits`.

## Blockers

- **Live link:** needs a Railway or Render account.
- **Realistic tests:** voice notes from real people. Bill photos are covered.

## Decisions

- **Similar look to Rupya, our own code and artwork.** The user chose this knowing Rupya's terms. PLAN.md lists what we keep and what we change.
- **FastAPI and React, not one language.** Sarvam's Python SDK covers all five products we use.
- **Postgres on port 5433,** so it doesn't clash with one already on 5432.
- **First sketch of Home and Listening** is `docs/main-screen-sketch.png`, made for the hackathon form. It's a starting point for feat-003; the user hasn't approved it as the design yet.
- **The app is called PaiSay.** The user picked it on 2026-12-25, replacing Bolkhata. It hasn't been checked for availability. The local database, its login and the test database were renamed to match, in place, with the data kept.

- **Screens before voice.** The user asked on 2026-12-25 to match Rupya's screens first with our own theme, and agreed the order in PLAN.md on 2026-12-26. `docs/screens.md` lists every screen from their recording.

- **Sarvam is never faked in tests.** The user's rule, 2026-12-26: only live calls show real failures.
- **Prism decides, Sarvam-105B only copies.** 105B turns a sentence into names and numbers. Prism decides what the sentence is about, confirms each change, and scores the shares. Code does the sums. The same split between understanding and logic is used by [Rasa CALM](https://rasa.com/docs/learn/concepts/calm/), [LiveKit's drive-thru agent](https://github.com/livekit/agents/tree/main/examples/drive_thru) and [SignalWire's](https://github.com/signalwire-demos/holyguacamole).
- **Measure a Prism question before relying on it.** Wording matters more than expected: ask it about right and wrong answers and pick the wording that separates them. The thresholds in `understand.py` come from that.

## Sarvam lessons

- On `/v2`, thinking only turns off with the string `reasoning_effort="none"`. The Starter plan refuses `max_tokens` over 4,096.
- With nothing to note, Sarvam-105B copies its worked examples into the answer. That once rewrote a bill, so `confirm.py` checks every bill and money change.
- Sarvam-105B does arithmetic when tempted: "we paid 4300, there was an offer" came back as a discount of 470. `confirm.py` refuses numbers nobody said and looks for the one they did.
- A retry has to say what was wrong. "Listen again for the coke" made it invent a coke.
- Extra context hurts it. The sentence before is only sent when this one can't be understood alone.
- The SDK retries when Sarvam answers with an error, but not when it can't connect. `server/sarvam/__init__.py` adds that.
- One Dictate vocabulary word over 64 characters gets all the settings refused.
- Document AI charges by the page and reads up to 500, so PDFs are limited to 5.

## Notes for the Next Session

- `tables.db` is left over from the old app and isn't in git. It holds friends' names. Don't delete it without asking.
- Files to read first: `PLAN.md`, `docs/screens.md`, `web/src/App.tsx`.
