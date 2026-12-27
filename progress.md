# Progress

**Last updated:** 2026-12-27, evening
**Deadline:** the night of Dec 29 (the hackathon page says updates close at 12 AM IST on Dec 30)

## Where things stand

Everything in `PLAN.md` that doesn't need the user is written: the server, the Android app, the website with the same features, the daily spending limit, and the code review. **Nothing since `0a4b1b5` is committed, and nothing since `ef82973` is deployed.** The app and the website need the new server.

| Part | Tried | Not checked |
| --- | --- | --- |
| Website, on a computer and at phone size | In the desktop app's browser: a bill from photo to saved shares, exact to the paisa, Home's number following it, and undo; every page and form in light and dark, a real bill photo dropped and read, typing a bill in, saving and undoing, groups, settling up, settings, a second person joining by invite. In Chrome with recorded speech as the microphone: live words, the right split, the next question. Contrast, names and sizes of all controls measured | A real voice, a phone's camera in a browser, Safari and Firefox, a real screen reader |
| Android app | On the phone, 2026-12-27, after its code was shared with the website: Home, a bill, its forms and their error messages, telling it an expense, correcting it, undoing and throwing it away. The who-had-it buttons moved to `shared/` after that, and were only tried on the website. Before that, everything listed in `feature_list.json` | Photo to shares since the code was shared: the phone was on a call when it was time to try. A real voice, the camera, spoken replies, TalkBack, opening an invite with the app closed |
| Release APK | Built on 2026-12-27, 49 MB, for `https://paisay.up.railway.app`. Its contents were checked: the new address and none of the old ones, the final code, both phone processor types | **It has never been opened.** Its server isn't there yet |
| Server | 309 tests, and all live ones. The container was built and started with an empty database | The new version on Railway |
| Paying by UPI | The pay page on a computer and at phone size | A real payment, scanning the QR code |

The phone is a LAVA LXX504, 360x800, on Android 14, against the Mac's server and the real Sarvam.

## What needs the user

1. **Say yes to committing, pushing and deploying.** The container updates the live database itself when it starts, to migration 0005. A session called "Website URL" is waiting to do this and to change the address to `https://paisay.up.railway.app`, which is what the release APK talks to.
2. **Then install the release APK** on the phone and split a bill by voice, with the camera. It takes the place of the developer build there. Then it can go on GitHub Releases.
3. **Choose how the APK is signed, before it's shared.** It's signed with the key that comes with React Native, which is the same in every project and public. So anyone could make an app that installs over PaiSay as an update. Your own key needs a password only you should know. Changing the key later means everyone has to uninstall first, which removes their ledger.
4. **Read the Tamil,** or ask someone who can.
5. **For "Continue with Google"**, in a Google Cloud login only they can make: a project, its consent screen, an Android client for the package `app.paisay` with the SHA-1 of the key that signs the APK, and a web client ID for the server to check sign-ins against. The button goes above the username in `WelcomeScreen.tsx` and `WelcomePage.tsx`. Everything else works without it.
6. **Decide:** should only the person who added an expense be able to change it? That's how it is now.
7. **The demo video, and submitting.**

## Live results

All with the real Sarvam, on 2026-12-27. `./init.sh live` runs them.

| What | Result |
| --- | --- |
| Who had what on a bill | 92 of 92. Half within 0.6s, slowest 2.1s. Seven are new, about only some people having a dish |
| An expense told without a bill | 36 of 37. The miss: "Cab 900 ki, Karan ka hissa double hai…" was split evenly. It was right in the run before, so it's Sarvam-105B giving different answers |
| Everything else said to Home: its kind, answers to "Shall I save it?", questions, paybacks, groups | 157 of 157 |
| Whole conversations, through the API | All pass: 11 about a bill, and all of Home's |
| Replies in another language | All pass. In one run, one Punjabi reply was left in English. It was right 8 times out of 8 after that |
| A nickname gets "Did you mean Abhishek?" | 16 of 18 do. 1 of 18 other names gets one for nothing |
| Bill sentences not seen before, on three real bills (2026-12-26) | 67 of 73 right the first time. The others are what we tuned on, so this is the more honest number |
| Real receipt photos (2026-12-26) | 198 of the 201 that list dishes add up. About 4s and Rs 1 each |

The receipts are in `~/Desktop/reference/large-receipt-image-dataset-SRD` and aren't ours to publish.

## Known misses and gaps

**On Home**

- "থাক" (let it be) isn't taken for a plain no, so it asks again. It never saves.

**On the website**

- On a phone, a call or a locked screen ends the microphone, and what was said until then is kept.
- It can't be installed like an app, and doesn't work offline.

**Accounts**

- You can't add an expense to a group a friend made. You can see it, get reminded and pay in it.
- Two friends who turn out to be the same person can't be merged.
- In dark mode there's a light flash when the app opens, and Android's own confirm box follows the phone's theme.

**On a bill**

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
- Each sentence takes about 1.3 calls to Sarvam-105B and 3.5 to Prism: 2.5 when it was last counted, plus one added since to ask about undo. On pay as you go that's about 45 sentences a minute across everyone.

## Live server

- https://app-production-ef0a3d6b.up.railway.app, running `ef82973` since 2026-12-27. It will become https://paisay.up.railway.app, which nobody has claimed yet, so check it's still free first.
- Railway project `paisay`, on the trial: $5 or 30 days, no card. `app` and `Postgres` are both in Singapore. `SARVAM_API_KEY` is set there, and `/api/health` is checked on every deploy.
- Tried on the address with `tests/live/bills/dinner.jpg` and a computer voice: scan in 6s, live words, the right split, and the spoken reply. Not tried: a real phone, a real voice.
- **The version there has no spending limit.** The new one stops at Rs 300 a day, or `DAILY_LIMIT_RUPEES`. If the credit is being misused, `railway domain delete app-production-ef0a3d6b.up.railway.app --service app` turns the address off. Ask the user first.
- To deploy, run `railway up --service app` from a clean copy of a commit, because it uploads the folder as it is. Railway ignored a `railway.json`, so settings go through `railway environment edit`, as JSON on stdin.

## Decisions

- **Splitfast's flow, our own look, drawings and code.** The user's choice on 2026-12-27, replacing the look based on Rupya. Splitfast's terms forbid copying it, so its frames stay out of this repo.
- **Nothing to tap in "who had what".** The user's rule, 2026-12-27. Tapping a dish to fix it by hand stays as a fallback.
- **An Android app and a website with the same features.** The user asked for the website to be made for computers on 2026-12-27, replacing the plan to remove it. No iPhone app. `PLAN.md` lists everything that's parked.
- **What isn't layout is in `shared/`.** The two apps had the same forms and the same conversation written twice.
- **FastAPI and React, not one language.** Sarvam's Python SDK covers all five products we use.
- **Postgres on port 5433,** so it doesn't clash with one already on 5432.
- **One spending limit: Rs 300 a day in total.** The user's choice on 2026-12-27. It's counted from Sarvam's prices in `server/sarvam/spending.py`, and when it's used up, bills can still be split by hand. No limit on scans or spoken sentences for each person.
- **Who paid is one person,** asked together with "was there a discount?" and at most once more.
- **The app is called PaiSay.** The user picked it on 2026-12-25, replacing Bolkhata. It hasn't been checked for availability. The local database, its login and the test database were renamed to match, in place, with the data kept.
- **A name stays as it was said.** Code matches it to a friend only when it's the same name, or another spelling of it. A close one gets a hint, and only a tap makes it them.
- **One expense is one row,** seen from both sides. Friends are connected only by an invite, never because names match. The name someone chose is on screen, and the name you call them goes on working when you talk.
- **Only a clear yes saves.** Anything Prism isn't sure about is asked again.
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
- **Telling Prism what doesn't count works better than moving the limit.** "Mat karo" scored 0.91 as asking for an undo. With "Refusing, like 'mat karo', isn't asking to undo" added to the question, it scored 0.10, and real undo requests stayed where they were.
- **What they were asked before changes the score too.** Undo in Telugu scored 0.55 next to "₹30 each. Shall I save it?", and 0.93 with nothing but the sentence. So undo is asked on its own.
- When one question is fooled by some sentences and a second by others, their average separates better than either. "Undo", "only Tara had it" and "he" all work that way.
- One question with four options did worse than four yes-or-no questions: it took "make it like before" for a yes in six languages.
- Given a list of friends, Sarvam-105B writes Rahul for Raju, or leaves Raju out. So it isn't told who the friends are, and code matches the names afterwards.
- A translated reply can keep every number and still swap who owes whom. The prompt shows both directions in every language, and Prism checks the result. If that fails, the reply stays in English.
- "We shared everything" made it drop dishes. Prism is asked if that's what was said, and code gives out the rest.
- After a burst of calls, it goes on answering 429 for some seconds. Space them out by a third of a second.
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

## Notes for the next session

- `tables.db` is left over from the old app and isn't in git. It holds friends' names. Don't delete it without asking.
- Read first: `PLAN.md`, the design canvas, `shared/`, `server/splits/understand.py`. `docs/screens.md` is only for the parked money tracker.
- The release APK asks for "draw over other apps", which comes with React Native's template and isn't needed. Take it out with `android.blockedPermissions` in `app/app.json` when it's next built, and check the developer build still opens its menu.
- If the phone disappears from `adb devices` while plugged in, restart adb.
- `app/android/` and the APK in it aren't in git. `npm --prefix app run release` makes them again.
- Live tests hit Sarvam's rate limit when two runs go at once. One at a time.
