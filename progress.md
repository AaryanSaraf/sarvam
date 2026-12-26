# Progress

**Last Updated:** 2026-12-27
**Deadline:** the night of Dec 29 (the hackathon page says updates close at 12 AM IST on Dec 30)

## Current State

- **Active feature:** feat-014, Instant Split. Built and tested with live Sarvam calls. The user is trying it on localhost, then it gets deployed.
- **Waiting for the user:** approval of the look in feat-003 (Home still runs on `web/src/sample.ts`).
- **Works now:** Instant Split at `/split`, Home at phone and desktop size in both themes, guest ledgers, a health check, and the container. Every other screen shows "This screen isn't built yet".

## Instant Split: live results

| What | Result on 2026-12-26 and 27 |
| --- | --- |
| `./init.sh live` | Passes, after the review of 2026-12-27. 66 of 68 sentences, half of them within 0.5s, slowest 1.3s. Both misses asked a question, and neither gave a wrong split: "no, it was for me and Rahul", and "naan maine do khaye, un dono ne ek ek". |
| The same, on the code before quantities were reworked | 59 of 60. Missed "Rahul ate 60 percent of the biryani and I had the rest" |
| Sentences not seen before, on three real bills | 67 of 73 right the first time (21/25, 24/24, 22/24) |
| Real receipt photos | 198 of the 201 that list dishes add up. About 4s each |
| Photo to finished split, in the browser | Right on two real Indian bills, 14 and 8 lines |

**Every full live run of the quantities work, in order.** The code changed between runs.

| Run | Result |
| --- | --- |
| 1 | Failed 1 of 11 tests: the naan was lost from "naan maine do khaye, un dono ne ek ek". Caused by the new worked example. Fixed. The sentence score wasn't captured |
| 2 | Failed 1 of 11 tests: "baaki sab teeno ne barabar baanta" left the 3 Coke out. Right 10 of 10 times afterwards, in code this work didn't touch. It can still happen. The sentence score wasn't captured |
| 3 | Passed, 64 of 65 sentences. In the sentence from run 1, everyone also got a coke nobody mentioned. Fixed: a dish they didn't name stays as it was when they named another |
| 4 | Passed, 65 of 65 |
| 5 | Passes. 64 of 65 sentences, half of them within 0.6s, slowest 1.4s. All 60 from before are right, and so are the 3 agreed for quantities. Missed one of 2 extra ones: "no, it was for me and Rahul" got a needless question, though it was right in runs 3 and 4. |
| | **After the code review of `server/splits`, which fixed 7 wrong splits and needless questions** |
| 6 | Failed 1 of 12 tests: the whole conversation, where "un dono ne ek ek" was asked about. The code before the review did that in 4 of 6 runs too. The sentence score wasn't captured |
| 7 | Failed the same test. 67 of 68 sentences: "I had one lime soda too" took the soda from Rahul |
| 8 | Failed the same test. The sentence score wasn't captured. The test now answers "ek ek" when it's asked, as agreed, and still wants the same split |
| 9 | Passed, 67 of 68. The lime soda was still wrong, because the Prism question had been measured without the app's real context. Fixed, then right 10 of 10 |
| 10 | Passed, 66 of 68, as in the table above. One live test, for a discount that's too much, was added after it and run on its own |

The original 60 sentences are the ones we tuned on, so 67 of 73 is the more honest number. Most of those misses were fixed afterwards.

The receipts are in `~/Desktop/reference/large-receipt-image-dataset-SRD` and aren't ours to publish. Reading one costs about Rs 1. Of the three that don't add up, two don't on paper either, and one had its total misread. Six more are card slips with no dishes, and the app says so.

**Known misses**

- "maine bhi lime soda piya", when Rahul already had it, gets an odd question ("Priya ne kya khaaya ya piya?"). "I had one lime soda too" is right.
- "I had one lime soda", without "too", when Rahul already had it, sometimes moves it to the speaker and sometimes asks.
- "I had 2 naan", then "Rahul and I also shared one" replaces the 2 or asks, instead of adding.
- Whether a dish comes as a plate of pieces is Prism's guess from its name. A brownie counts as sliced, so it can ask one question too many.
- "I'll pay for Tara's burger" is noted as Tara having it.
- Percentages for some and "we split the rest" in one sentence can come out wrong.
- Sharing some of a line, when Sarvam-105B hears it as all of them: "do naan hum teeno ne baant ke khaye" gives everyone 4/3, and "நானும் Rahul-உம் ஒரு கோக் ஷேர் பண்ணோம்" shares all 3 Coke. Prism agrees with it, so nothing is asked. The Hindi "एक कोक मैंने और राहुल ने मिलकर पी" is asked about.
- Answering the Hindi each-or-between question with the English "between them" just asks it again. "Mil ke ek", "ek ek" and their Devanagari forms all work.
- "I had half" with no dish, right after a question about something else, isn't matched to a dish. It asks.
- "we" at a table of three means everyone, even in "we shared one coke, half each".
- Pieces show on the bill only once two people have given a number. Until then the reply asks for the others, but the plate still says "Who had this?".
- "He" right after two people were named ("Rahul had the biryani and Karan the dal", then "he had two naan") is a guess. It shows on screen but isn't asked about.
- Sarvam-105B gives slightly different answers to the same sentence, even at temperature 0. Repeat a sentence several times before calling it fixed.
- Each sentence takes about 1.3 calls to Sarvam-105B and 2.5 to Prism. On pay as you go that's about 45 sentences a minute across everyone.

**Not tested:** a real person's voice, a noisy room, a real phone.

## What's Next

1. feat-014: fix whatever the user finds on localhost. The container on port 8000 needs `docker compose up --build` to get the quantities work.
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
- **A number is stored with what it counts,** decided 2026-12-26: `units` on the bill, `pieces` of a plate, or a `share` of the whole line. Pieces stay in the draft as they were said, and the split is worked out from them again after every new count.
- **"One each" or "one between them" is asked about when both fit.** Sarvam-105B mixes them up in both directions, and more prompt wording didn't help. The user's call on 2026-12-27: stop tuning it and ask.
- **A discount never takes anyone below zero.** What doesn't fit waits on items nobody has been given yet. If there still isn't enough, it asks how much it was and who it was for. Cashback works the same way.
- **Measure a Prism question before relying on it.** Wording matters more than expected: ask it about right and wrong answers and pick the wording that separates them. The thresholds in `understand.py` come from that. Measure with the exact state the app sends: one wording scored 0.92 with extra context and 0.16 without it.

## Sarvam lessons

- On `/v2`, thinking only turns off with the string `reasoning_effort="none"`. The Starter plan refuses `max_tokens` over 4,096.
- With nothing to note, Sarvam-105B copies its worked examples into the answer. That once rewrote a bill, so `confirm.py` checks every bill and money change.
- Sarvam-105B does arithmetic when tempted: "we paid 4300, there was an offer" came back as a discount of 470. `confirm.py` refuses numbers nobody said and looks for the one they did.
- A retry has to say what was wrong. "Listen again for the coke" made it invent a coke.
- It reads the notes literally. A plate noted as "Me 2 pieces" made it drop the 4 from "Rahul had 4", 4 times out of 4. With "the other pieces nobody yet" added it was right 6 out of 6.
- Prism won't divide. "The three of us shared two of the cokes" scored 0.07 as "2/3 of one each" and 0.86 as "shared 2 equally", so it's asked both ways and either will do.
- Don't ask Prism the same thing twice and take the better answer. The same split scored 0.23, then 0.33, and got past the cut-off of 0.3.
- Extra context hurts it. The sentence before is only sent when this one can't be understood alone.
- The SDK retries when Sarvam answers with an error, but not when it can't connect. `server/sarvam/__init__.py` adds that.
- One Dictate vocabulary word over 64 characters gets all the settings refused.
- Document AI charges by the page and reads up to 500, so PDFs are limited to 5.

## Notes for the Next Session

- `tables.db` is left over from the old app and isn't in git. It holds friends' names. Don't delete it without asking.
- Files to read first: `PLAN.md`, `docs/screens.md`, `web/src/App.tsx`.
