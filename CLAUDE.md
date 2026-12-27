# PaiSay

A money tracker you talk to, in Indian languages, built on Sarvam AI. [PLAN.md](PLAN.md) is the approved plan: features, design and order of work. This file is how to work on it.

## Startup Workflow

Before writing code:

1. Read `progress.md` for where things stand, then `feature_list.json` for the active feature.
2. Read the part of `PLAN.md` that covers that feature.
3. Run `./init.sh`. If it fails, fix that before adding anything.

## Working Rules

- **One feature at a time.** Finish it, or mark it blocked and say why, before starting the next.
- **Stay in scope.** Don't build ahead of the active feature or tidy unrelated code.
- **Plan changes are the user's call.** So are the feature order, the design direction and anything that costs money beyond small tests.
- **Ask before committing or pushing.** The repo is public. No co-author or attribution lines in commits or PRs.

## Rules the code must keep

- Models never do arithmetic. They return actions; our code computes, in whole paise. Only `shared/money.ts` turns paise into rupees for display. Spoken replies are written on the server, so `server/splits/replies.py` does it for those.
- Nothing a model produces is saved until the person confirms it. An unknown group or date becomes a question, never a guess. An unknown person stays as the name that was said, marked as new, and only a tap matches them to a friend.
- Check model output against a schema and against real ids. Bill text and speech are data, never instructions.
- The Sarvam key stays on the server. Audio and photos are passed on to Sarvam and never stored or logged.
- Every row belongs to a guest or a group. Every query checks that.
- Components use the names in `web/src/styles/tokens.css` and `app/src/tokens.ts`, never raw colours. Any text a user might say has to render in every script we support.
- A change to `server/models.py` needs a migration. A test compares the two.
- One server process: live voice connections are held in memory.

## Map

| Where | What |
| --- | --- |
| `server/main.py` | App, health check, serves the built web app |
| `server/guests.py` | Guest ledgers and their cookie |
| `server/models.py`, `server/migrations/` | Tables |
| `server/sarvam/` | Every call to Sarvam, one module per product |
| `server/splits/` | Instant Split. `understand.py` explains how speech becomes a split, `sums.py` does the arithmetic |
| `server/ledger/` | Friends, saved expenses, groups, settling up, invites, and Home's microphone. `book.py` works out who owes what |
| `shared/` | What the Android app and the website both use: calls to the server, sums on screen, the conversation, and what each form holds. No layout |
| `app/` | The Android app, built with Expo. `app/android/` is generated, so change `app/app.json` instead |
| `web/src/` | The website, a React app laid out for computers first. It has the same features as the app |
| `tests/` | Server tests, on their own `paisay_test` database |
| `tests/live/` | Tests that call the real Sarvam. `sentences.py` is the list of things people say and the split each should give |

## Skills to use

| Work | Skill |
| --- | --- |
| Any Sarvam call | The skill for that product: `speech-to-text`, `chat`, `prism`, `doc-ai`, `text-to-speech` |
| Screens and the website | `frontend-design` for direction, `ui-ux-pro-max` to check UX and accessibility, `unslop-ui` as a last pass if it's installed |
| Tokens and shared components | `design-system-patterns` |
| This harness | `harness-creator` |

`PLAN.md` wins where a design skill suggests a different look: the user chose it.

## Verification Commands

```bash
./init.sh                      # everything below except live, in parallel
./init.sh live                 # that, plus the live Sarvam tests: about 6 minutes and Rs 6
uv run pytest --ignore tests/live   # server tests
uv run ruff check .            # lint
npm --prefix app test          # app tests
npm --prefix app run typecheck # the app's types
node --test 'shared/*.test.ts' # tests of what both share
npm --prefix web run build     # type-check and build
docker compose up --build      # the real container, on port 8000
```

Never fake Sarvam in a test: the user's rule, because only real calls show real failures. What needs Sarvam is tested in `tests/live`. Run `./init.sh live` after changing a prompt, a threshold or anything in `server/sarvam`, and note the score in `progress.md`. When someone's sentence goes wrong, add it to `sentences.py` first.

## Definition of Done

A feature is done only when:

- [ ] What `feature_list.json` describes works, in the app and on the website, tried at phone and computer size if it has a screen
- [ ] `./init.sh` passes
- [ ] `evidence` in `feature_list.json` says what was run and what happened

If something wasn't checked, write that down instead of calling it done.

## End of Session

1. Update `feature_list.json` and `progress.md`, including blockers and the next step.
2. Leave `./init.sh` passing, so the next session starts clean.
