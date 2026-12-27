# Progress

**Last Updated:** 2026-12-27
**Deadline:** the night of Dec 29 (the hackathon page says updates close at 12 AM IST on Dec 30)

## Current State

- **What the user asked for, 2026-12-27:** every screen and flow on the canvas, in the Android app. **They're all written, and run on the user's phone.** `app/index.ts` opens the real app, and the test screen is gone. All of it is uncommitted.
- **Where they are:** `app/src/home/` (Home, what its mic brings back, a friend, marking as paid, You), `split/` (reading, check, bill, shares, "Check this", and the forms for fixing things by hand), `scan/`, `group/` (a group, its form, settling up). `HomeTalk.tsx` is Home's microphone, with any screen above it.
- **The live server runs old code,** and `app/.env` points at it, so the new app doesn't work with it. Use the Mac's server over USB, or a deploy the user has agreed to: `uv run alembic upgrade head`, `uv run uvicorn server.main:app --port 8000`, `adb reverse tcp:8000 tcp:8000`, and `EXPO_PUBLIC_SERVER=http://localhost:8000 npm --prefix app start`. The Mac's own database has the migration.
- **The website stays** until the user has tried the app.

### Tried on the phone, 2026-12-27

LAVA LXX504, 360x800, against the Mac's server and the real Sarvam. The user was asleep next to it, so nothing used its microphone, speaker or camera.

- **By recorded voice,** with a file in place of the microphone and silence in place of the speaker (a temporary patch, taken out again). One tap split the sample bill in Hindi: live words, dishes highlighted, faces landing before the microphone closed, 20% off, who paid, and "हाँ, सेव कर दो" saved it. The amounts are the canvas's. In Tamil: the cab for ₹630, then "Karan was there too".
- **By typing:** the same bill, the cab in Tamil, a question, a payback, a new group. Undo after saving a bill works.
- **By hand:** portrait and settings, a group, marking as paid, a UPI link up to Android's share sheet, a bill photo from the file picker (about 5s), a bill that doesn't add up, seven people and twelve dishes, and 130% text.
- **The pay page,** in a browser at 375 wide.

**Not checked:** a real voice in the phone's microphone, spoken replies and the black wave moving with them, the camera, PDFs, paying from a UPI app, and TalkBack. The phone locked before these could be tried on it: changing or removing something already saved, and the fix that opens a saved bill on everyone's shares.

### Next

1. The user tries it: talking to it, and scanning with the camera.
2. Commit, and deploy the new server. Both need the user's OK.
3. The release APK, against the live server.

### Home's live results, 2026-12-27

`tests/live/test_home.py`: 8 of 8 tests pass. 37 of 37 told expenses, and 135 of 136 sentences on Home. The miss: "मैंने Tara को wifi के 150 दे दिए" is taken for an expense, not paying Tara back.

Known gap: "I settled everything with Priya" when it's Priya who owes says you don't owe her anything.

## Instant Split: live results

| What | Result on 2026-12-26 and 27 |
| --- | --- |
| `./init.sh live` | Passes, with who paid added. 77 of 79 sentences, half of them within 0.5s, slowest 1.1s. Both misses asked a question, and neither gave a wrong split: "naan maine do khaye, un dono ne ek ek", and "Priya paid 1500, there was some Zomato offer". |
| `./init.sh live`, later on 2026-12-27 with everything on the server | Passes. 79 of 80 sentences, half within 0.6s, slowest 1.3s. The miss asked a question: "naan maine do khaye, un dono ne ek ek" |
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

| | **After who paid was added, with 11 sentences about it** |
| 11 | Passed, 78 of 79. Missed "un dono ne ek ek" |
| 12 | Passed, 77 of 79, as in the table above. Only the wording of a reply changed since run 11 |

The original 60 sentences are the ones we tuned on, so 67 of 73 is the more honest number. Most of those misses were fixed afterwards.

The receipts are in `~/Desktop/reference/large-receipt-image-dataset-SRD` and aren't ours to publish. Reading one costs about Rs 1. Of the three that don't add up, two don't on paper either, and one had its total misread. Six more are card slips with no dishes, and the app says so.

**Known misses**

- "maine bhi lime soda piya", when Rahul already had it, gets an odd question ("Priya ne kya khaaya ya piya?"). "I had one lime soda too" is right.
- "I had one lime soda", without "too", when Rahul already had it, sometimes moves it to the speaker and sometimes asks.
- "I had 2 naan", then "Rahul and I also shared one" replaces the 2 or asks, instead of adding.
- Whether a dish comes as a plate of pieces is Prism's guess from its name. A brownie counts as sliced, so it can ask one question too many.
- "Priya paid 1500, there was some Zomato offer" sometimes asks if the offer was a discount, a tip or cashback.
- One person pays. "Rahul and I paid half each" gets "I can only note one person who paid."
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

**Not tested:** a real person's voice, a noisy room, a real phone and its camera, a real screen reader.

## What's Next

The order and dates are in `PLAN.md`, under "Order of work".

1. feat-003 in the Android app. The website's screens are the working reference: same server calls, and the turns of the conversation are in `web/src/split/useTalk.ts`. Also fix whatever the user finds when they try it.
2. feat-009: the Rs 300 a day limit, then the release APK. The live server is up. The APK isn't shared until the limit is on.
3. A few friends try it on Dec 28. Fix what they find before going on, and add every sentence it got wrong to `sentences.py`.
4. feat-015: faces land as you talk.
5. feat-016, then feat-004, 011, 007 and 008.

The container on port 8000 needs `docker compose up --build` to show the new website. Its screens don't work with the old server.

## Live server

- https://app-production-ef0a3d6b.up.railway.app, running `ef82973` since 2026-12-27. Set `EXPO_PUBLIC_SERVER` to it for the release APK.
- Railway project `paisay`, on the trial: $5 or 30 days, no card. `app` and `Postgres` are both in Singapore. `SARVAM_API_KEY` is set there, and `/api/health` is checked on every deploy.
- Tried on the address with `tests/live/bills/dinner.jpg` and a computer voice: scan in 6s, live words, the right split, and the spoken reply. Not tried: a real phone, a real voice.
- **There is no spending limit yet.** It goes on before the APK is shared. If the credit is being misused, `railway domain delete app-production-ef0a3d6b.up.railway.app --service app` turns the address off. Ask the user first.
- To deploy, run `railway up --service app` from a clean copy of a commit, because it uploads the folder as it is. Railway ignored a `railway.json`, so settings go through `railway environment edit`, as JSON on stdin.

## Blockers

- **Release APK:** still to be built, against the live server above.
- **Realistic tests:** voice notes from real people. Bill photos are covered.

## Decisions

- **Splitfast's flow, our own look, drawings and code.** The user's choice on 2026-12-27, replacing the look based on Rupya. Splitfast's terms forbid copying it, so its frames stay out of this repo.
- **Nothing to tap in "who had what".** The user's rule, 2026-12-27. Tapping a dish to fix it by hand stays as a fallback.
- **Phone layout only** in this version. Accounts, expenses shared between friends' phones, and dark mode came back into the plan on 2026-12-27, the user's choice. `PLAN.md` has them under "Accounts and friends", and lists what's parked.
- **FastAPI and React, not one language.** Sarvam's Python SDK covers all five products we use.
- **Postgres on port 5433,** so it doesn't clash with one already on 5432.
- **One spending limit: Rs 300 a day in total, on before the APK is shared.** The user's choice on 2026-12-27, replacing "none for now" from earlier that day. No limit on scans or spoken sentences for each person. Until it's on, anyone with the link spends the user's Sarvam credit, about Rs 3 a bill.
- **Who paid is one person,** asked together with "was there a discount?" and at most once more.
- **The app is called PaiSay.** The user picked it on 2026-12-25, replacing Bolkhata. It hasn't been checked for availability. The local database, its login and the test database were renamed to match, in place, with the data kept.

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

## Screen lessons

- Each turn of the conversation swaps the buttons in the voice panel, so keyboard focus has to be moved on (`useKeptFocus` in `VoicePanel.tsx`). A new screen puts it on its title.
- A screen reader only hears about text that changes inside an area that was already there. Replies PaiSay says out loud aren't announced as well, because the microphone may be open by then.
- Phones have no hover. Anything that can be pressed needs an `active:` style.
- Check large text with Chrome's own font size setting (`Page.setFontSizes`). Setting it on `<html>` skips the media queries.
- Mute any browser used for testing: PaiSay talks.
- In React Native, `bottom: "100%"` did nothing here, because the parent's height comes from its content. Use a negative `top`.
- Screens placed with `absoluteFill` ignore their parent's padding, so a `KeyboardAvoidingView` needs a plain view between it and them.
- `minimumFontScale` wasn't kept to on Android: long names shrank until nobody could read them.
- Android says a permission is blocked when its question was only closed. Ask again before sending anyone to settings.
- Metro doesn't notice edits when `CI=1` is set.

## Notes for the Next Session

- `tables.db` is left over from the old app and isn't in git. It holds friends' names. Don't delete it without asking.
- Files to read first: `PLAN.md`, the design canvas, `web/src/split/`, `server/splits/understand.py`. `docs/screens.md` is only for the parked money tracker.
