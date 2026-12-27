# Plan: split bills by talking

Name: **PaiSay** (not checked for availability). Track: Save More Money.

Scan the bill and say who had what, in the language you'd say it in. PaiSay works out each person's share, asks about anything you missed, and keeps track of who owes whom.

Rewritten on 2026-12-27, when the user chose the screens on the [design canvas](https://claude.ai/artifact/PzJpkveQYV14rMbXNxjw7b). **The canvas is the reference for how every screen looks.** The plan before this was a personal money tracker modelled on Rupya. It's in git at `614cf31`, and what's left of it is under [Parked](#parked).

**PaiSay is an Android app and a website,** with the same features. The user decided on the app on 2026-12-27, and later that day that the website stays too, made for computers. The app is built with Expo in `app/`, and the APK is built on the Mac. The website is in `web/`, and is served by the same server. An iPhone app is parked, because it needs a paid Apple account. Until then, iPhones can use the website.

## What makes it ours

The flow follows [Splitfast](https://splitfast.ai): one big number, people, a scanned bill, groups, few payments. The differences are the point of the app.

| Splitfast | PaiSay |
| --- | --- |
| Tap each person on each dish | Say it once: "Paneer सबने share किया, biryani Rahul की थी" |
| Shows what's unassigned and waits | Asks out loud: "दो gulab jamun बचे हैं. किसने खाए?" Then listens |
| Its mic drafts an expense from a sentence | Voice also splits the bill item by item, corrects it, saves it and settles up |
| Its site shows it in English | English and ten Indian languages, mixed as people mix them. Answers in yours |

Splitfast's terms forbid copying it. We take the idea of the flow. Its artwork, wording, name and code stay out, and so do its images, even as files in this repo.

## Screens

| Screen | On the canvas | What it does |
| --- | --- | --- |
| Home | Home | What you get back or owe, then each friend. Groups are the second tab |
| Scan | Scan | Camera, photo or PDF. Goes straight to the bill when it adds up |
| Bill | Ready to talk, You talk, It asks | The bill, each person's running amount, and the voice panel |
| Shares | Shares | What each person had and owes. Save by tapping or by saying "haan" |
| Say it | You talk (Tamil), Check it, Fix by voice | An expense without a bill |
| Groups | Groups, One group | Each group is a *bahi-khata*, a shopkeeper's ledger |
| Settle up | Settle up | Who pays whom, in few payments. Send a payment link, or say they've paid |
| Ask it | Ask it | A spoken question, the number, and the expenses behind it |
| Pay page | Not drawn | What a friend sees when they open a payment link |

**Not drawn yet,** so they follow the same system and get checked with the user as they're built: reading the bill, a bill that doesn't add up, thinking, typing, microphone blocked, an empty Home, more than four people, a long bill, asking who paid, the pay page, account setup, the friends list, inviting, settings, and dark mode.

## How each part behaves

**The voice panel** is on every screen except Scan, and shows whose turn it is.

| Panel | Means |
| --- | --- |
| Flat line, mic in the middle | Nobody is talking. Tap to talk |
| Yellow, top edge moving | You're talking. It stops after a pause |
| Black, top edge moving | PaiSay is talking. After a question, the mic opens by itself |

**Who had what has nothing to pick from.** The dish you mention is highlighted, and faces land on it. Tapping a dish still opens it for fixing by hand, and typing goes the same way as talking. Both have to stay, for a noisy room, a blocked microphone, or someone who can't speak.

**Faces land at every pause,** while you're still talking:

1. As words arrive, code matches them to dish names and highlights the dish. No model is needed.
2. Each time you pause, Dictate sends a clean version. The server works out the split from *everything said so far*, starting from the draft as it was before you spoke, and shows that as a preview.
3. When you finish, the last preview is what gets kept. So the answer is the same as today's, which waits until the end.

If previews arrive late or jump around, only the highlight stays while you talk, and faces land at the end.

**Who paid** is one person per bill, kept as `paid_by` in the draft. If nobody said, it's asked once everything has been given out, together with "was there a discount?". They may not know, so it's only asked once more after that. The last line then says what it means for you: "You paid, so ₹1,050 comes back to you."

**Checking the bill** is only a step when the lines don't add up to the printed total, or no total was found. In our test, 198 of the 201 real receipts with dishes on them added up.

**An expense without a bill is a bill with one line.** "Cab, 630, me, Rahul and Priya" becomes one item shared three ways. Corrections, uneven shares and discounts then work with the code we already have.

**Home's mic takes anything.** Prism decides what a sentence is: an expense, a question, someone paying back, or a new group. If it isn't sure, PaiSay asks.

**Portraits are chosen, never guessed.** A new friend starts as a coloured disc with their initial, because a name doesn't say what someone looks like. The colour stays theirs everywhere, always with their name nearby.

**Paying back.** A link opens our pay page, with the amount, a UPI QR code and a button that opens a UPI app. It's a web page because the friend doesn't have the app, and chat apps often don't make `upi://` links tappable. It's one small page from our server. PaiSay can't see whether the money arrived, so a debt stays until you say "Rahul ने दे दिए".

## Accounts and friends

Decided on 2026-12-27, replacing "one phone, and friends don't see your ledger".

**Setting up an account.** The first time the app opens, it offers "Continue with Google" or "Skip for now". Then it asks for a username, and a UPI ID if you want to add one. Skipping gives you a private ledger on this phone, as before. Signing in later keeps everything in it.

**A friend is anyone you've added, or split an expense with.** The friends list has "Add a friend". Splitting works by saying names, whether or not those people have the app:

| The name you say | What happens |
| --- | --- |
| A friend who's on PaiSay | The expense is in both your apps as soon as you save it |
| A friend who isn't yet | A normal split. They're marked as not on PaiSay |
| Not in your friends list | A normal split, with the name as you said it. The summary marks them as new, and they become a friend when you save |
| Close to a friend's name | The same, with a small hint: "Did you mean Rahul S?" One tap picks him. It's never changed without that tap |
| Shared by two friends at the table | PaiSay asks which one |

**Finding close names.** Code catches the same name and different spellings of it (`people.sounding_like`). Prism scores what's left against the friends list. Measure the question before choosing its cut-off.

**Inviting.** Tapping someone who isn't on PaiSay, in the friends list or in the summary, offers to invite them. The invite is a link. It opens a web page with what they owe, and a button to join in the browser or in the app, where they confirm it's them. For a group, one link does for everyone, and each person taps their own name. A name can only be taken once, and you can disconnect someone if the wrong person took it.

**Once they're connected:**

- You're in each other's friends lists.
- An expense is saved once, on the server, and you both see that one. Corrections show up for both.
- Old expenses with them appear too, however long ago they were, because they were saved under the same friend.
- They show under the username they chose. The name you called them still works when you talk.
- They only see expenses they're part of. Only the person who added an expense can change it, to start with.

Two accounts are never connected because their names match.

## The app

- **Expo and React Native, for Android.** One TypeScript app in `app/`. The app and the website call the same addresses on the server.
- **What isn't layout is shared.** Calls to the server, the conversation and what each form holds are in `shared/`, so a fix reaches both.
- **A development build, not Expo Go.** It's our own app with Expo's tools inside. After it's installed once, saving a file updates the phone in about a second. It's only built again when native code or permissions change.
- **Built on the Mac,** with Java 17 and Google's command line tools. No Expo account, no Android Studio, no emulator.
- **Over USB, the phone's `localhost:8000` is the Mac's server.** So voice can be tried on a real phone before the server is online.

| APK | For | How it works |
| --- | --- | --- |
| Development | Us | Loads its screens from the Mac |
| Release | Judges | Holds everything, and talks to the live server. Downloaded from GitHub Releases |

Judges on a laptop or iPhone can use the website. The hackathon form's "Live link" goes there.

**Built first for the app: one test screen,** for the two things that could have ruled Expo out. Live voice, from the phone's microphone through our server to Dictate and back. And all ten scripts, bold, mixed in one sentence, with wide amounts. The real screens replace it.

## The website

It's made for a computer first, and works on phones.

- **Three parts side by side on a computer:** friends and groups on the left, the page in the middle, PaiSay's voice on the right, always there. On a bill, the lines and everyone's share are next to each other, so nothing has to be switched.
- **A bill is dropped, pasted or chosen** instead of photographed. On a phone, the browser's camera is used.
- **Everything works from the keyboard,** and has an address of its own, so back, reload and new tabs work.
- **On a phone** it looks like the app: one thing at a time, with the voice at the bottom.
- An invite can be accepted in the browser. A payment link shows a QR code on a computer and a UPI button on a phone.

## How it works

```
Photo ──> Document AI ──> our code checks the total ──> bill
Mic ──> our server ──> Dictate ──> live words ──> highlight
                          │ at each pause
                          v
       Prism: what is this about?  ──>  Sarvam-105B: names and numbers
                          │
       Prism: did they really say that?  ──>  our code: sums ──> preview
                          │ you finish
                          v
        ask what's missing (Bulbul), or show the shares ──> you confirm ──> saved
```

`server/splits/understand.py` already does the middle of this.

**Rules the code follows**

- Models never do arithmetic. Our code computes, in whole paise.
- Nothing is saved until the person confirms. Every save can be undone.
- An unknown group or date becomes a question, never a guess. So does a name that two friends share.
- An unknown person never holds up a split. They stay as the name you said, marked as new, and are only matched to a friend by a tap.
- Balances are worked out from expenses and payments each time, never stored.
- The API key stays on the server. Audio and photos are passed to Sarvam and not stored by us.

| Sarvam product | Job | Price, pay as you go |
| --- | --- | --- |
| Document AI Extract | Reads the bill | ₹1 a page |
| Dictate | Live words, then a clean version at each pause | ₹0.50 a minute |
| Sarvam-105B | Picks out names and numbers, puts replies in your language | ₹10 in, ₹25 out per 1M tokens |
| Prism | Decides what a sentence is about, checks every answer | ₹4 per 1M tokens in |
| Bulbul v4 Flash | Says replies out loud | ₹2 per 1,000 characters |

A bill should cost about ₹3 from photo to shares. That's an estimate, to be measured. Sarvam-105B's price is introductory and only promised until the end of 2026, so check it again on Jan 1 if the live server stays up.

## Data

`users` and `splits` exist. New tables:

| Table | Holds |
| --- | --- |
| `friends` | Name, colour and portrait, belonging to a guest. Also the account they turned out to be, once connected |
| `invites` | The link for one friend or one group, who made it, and which names are taken |
| `groups`, `group_members` | Name, colour, and which friends are in it |
| `expenses`, `expense_shares` | What it was, when, who paid, and what each person owes. Points to its split |
| `payments` | Who paid whom back, how much, when |

`users` also gets a UPI ID, asked for the first time a payment link is sent. Each payment link has its own unguessable address and shows one amount, nothing else.

`users` also gets a username, and a Google ID for people who sign in. Our server checks Google's sign-in itself, so there's no Clerk or other service in between.

Without signing in, a ledger is kept by a cookie, which Android keeps for the app. Uninstalling the app or clearing its data loses it, and the app says so.

## Design

**Two voices, two colours.** Yellow is you, black is PaiSay. Yellow means nothing else except the mic, the main button and the highlighter on a dish.

| Token | Value | For |
| --- | --- | --- |
| `background` | `#faf7f0` | Page |
| `sheet` | `#ffffff` | The bill, cards |
| `raised` | `#f0ebe0` | Quiet buttons |
| `text` | `#17140f` | Text |
| `muted` | `#6a6256` | Second line |
| `brand` | `#f0b429` | Your voice, the mic, the main button, the highlighter |
| `voice` | `#12100d` | PaiSay's voice |
| `on-voice`, `on-voice-muted` | `#f3ede1`, `#b3aa9b` | Text on it |
| `money-in` | `#0f7a45` | Coming to you |
| `money-owed` | `#bf3128` | You owe |
| `khata-red`, `-blue`, `-green` | `#b3261e`, `#28478f`, `#1c6b4c` | Group covers, with white text |

Text on these backgrounds was checked: all of it is 4.9:1 or better. The friends' colours are in `tokens.css` too, eight of them, some darker than on the canvas so an initial can be read. The category tints still need names there; take their values from the canvas. The app's copy is `app/src/tokens.ts`.

- **Type:** Anek for everything, in ten scripts. Amounts are bold and slightly wide, which needs Anek Latin's `standard.css`. The other scripts keep `wght.css`: with width, Devanagari alone is 722 kB instead of 254 kB. The app has its own files in `app/assets/fonts`, 4.5 MB for all ten, and `Words` picks the font for each script. No serif.
- **Shapes:** round buttons, soft white cards, dashed lines on anything that's a bill.
- **Moving parts:** faces drop onto the dish, the highlighter sweeps, the panel's edge follows the sound. All of it holds still with reduced motion on.
- **Our own drawings:** the coin that talks, the portraits, the khata.
- **Light and dark.** It follows the phone, or what's chosen in settings. PaiSay's black panel would vanish on a dark page, so it needs its own dark colours. Every screen is checked in both.
- **On a computer** the voice panel is a column on the right, and its left edge is the sound wave. On a phone held sideways it goes next to the bill too.

## Order of work

The hackathon page says updates close at 12 AM IST on Dec 30, so the deadline is the **night of Dec 29**. Commit every day until then: the leaderboard counts build days. Each step ends with something to open and try.

| | Step | Done when | By |
| --- | --- | --- | --- |
| 1 | **New look** for splitting a bill, in the Android app (feat-003) | The test screen passes on a real phone. Then a real bill goes from photo to shares on screens that match the canvas, and it knows who paid | Dec 27 |
| 2 | **Live server and release APK** (feat-009) | The server stops calling Sarvam after ₹300 in a day, across everyone. Then someone else installs the APK from its link and splits a bill by voice, with no Mac involved | Dec 27 |
| | **Friends try it,** then fix what they find | A few friends have each split a bill on their own phones. Every sentence it got wrong is in `sentences.py`, and is right or listed as a known miss | Dec 28 |
| 3 | **Faces land as you talk** (feat-015) | Previews show at each pause, and `./init.sh live` scores about what it does now, 77 of 79 | Dec 28 |
| 4 | **Save, friends, Home** (feat-016) | A saved bill changes Home's number to the exact paisa, and undo puts it back | Dec 28 |
| 4a | **Accounts and shared expenses** (feat-017) | On two phones: I split a bill with someone new, invite them, and they see that expense and the older ones. A correction shows on both | Dec 28 |
| 4b | **Settings and dark mode** (feat-018) | Username, picture, UPI ID, spoken replies, theme, connected friends, deleting my data and a privacy note all work. Every screen has been looked at in light and dark | Dec 28 |
| 5 | **Say it** (feat-004) | At least 27 of 30 spoken expenses, in seven languages, come out right | Dec 28 |
| 6 | **Groups and settling up** (feat-011) | A trip settles in few payments, and a payment link opens a UPI app | Dec 29 |
| 7 | **Ask it** (feat-007) | A spoken question gets the right number, spoken back | Dec 29 |
| | **The website** (feat-020) | Everything the app does works on a computer too, laid out for it | Dec 27 |
| 7a | **Code quality review** (feat-019) | `thermo-nuclear-code-quality-review` has been run on the whole project, and what it found is fixed or written down. Then every test passes again, live ones too, and a bill still goes from photo to shares on the phone | Dec 29 |
| 8 | **Finish** (feat-008) | Sample bill, README, demo video, submitted | Dec 29 |

**The spending limit is ₹300 a day in total,** about 100 bills, and nothing else. You decided on 2026-12-27 not to limit scans or spoken sentences for each person. So one person can use up the day for everyone. When it's used up, the app says so and the bill can still be split by hand.

After step 2 there's something worth submitting, and every step after it leaves the app in that state. Step 2 comes early because judges can't use the APK without a live server.

**One session at a time,** each at extra high effort, committing often on the Mac. Two at once would edit the same files.

**No new features after 6 pm on Dec 29.** The code quality review has to be finished by then too. If time runs out, cut from the bottom: Ask it first, then groups. Faces landing as you talk is worth more than either, because it's what people will remember from the demo.

## Parked

Not in this version, unless the user brings one back.

- **Tracking your own spending:** entries, accounts, transfers, analytics, recurring bills, goals, categories. [docs/screens.md](docs/screens.md) lists those screens. The Home, sidebar and charts already built for it come out in step 1, so the live link never shows sample numbers. Until step 4 the app opens on scanning a bill.
- **Several phones splitting one bill at the same time.**
- **UPI payment screenshots.**
- **An iPhone app.** Expo can build one from the same code, once there's a paid Apple account.
- A page that advertises the app. The website is the app itself.
- Several people paying one bill, several expenses in one sentence.

## Done means

- On an Android phone, with sign-in skipped, someone scans a real bill and splits it without tapping a dish.
- It asks about whatever they left out, and nothing is saved before everyone's share is on screen.
- Shares add up to what was paid, to the exact paisa. So do balances after a few bills and payments.
- Microphone refused, network lost or Sarvam down: the bill can still be split by hand.
- An expense saved on one phone shows up on a connected friend's phone.
- A judge with no bill to hand can try the sample one.

## Needed from you

- **Someone to try the live server** on a phone: https://app-production-ef0a3d6b.up.railway.app. The key and the account are done.
- **Your Android phone,** plugged in with USB debugging on, while the app is being built.
- **A few friends** for ten minutes each on Dec 28, as soon as the APK can be shared. A real person's voice, a noisy room and a real phone are all still untested.
- **Someone who speaks Tamil** to read the lines on the canvas.
- **A Google Cloud login for the app,** for "Continue with Google". Only you can create it. Inviting and connecting friends doesn't need it.
- **The demo video:** you talking to it, on a real bill.
