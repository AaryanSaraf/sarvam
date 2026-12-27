# PaiSay

A money tracker you talk to, in the language you'd say it in. Built with Sarvam AI for the Year-End Hackathon.

**Status: being built.** Splitting a bill works. The rest comes next, in the order set out in [PLAN.md](PLAN.md).

## Split a bill by talking

Photograph a bill, then say who had what: "Biryani Rahul ki thi, naan sabne ek ek liya, aur 30% off mila tha." It asks about whatever you left out, and who paid. You get what each person owes, and can fix anything by saying so or tapping it. It works in English and ten Indian languages.

| Sarvam product | What it does here |
| --- | --- |
| Document AI | Reads the items, quantities, taxes and total off the photo |
| Dictate | Turns speech into clean text while you talk |
| Sarvam-105B | Picks out names, items and numbers from what you said |
| Prism | Decides what a sentence is about, and checks each answer Sarvam-105B gives |
| Bulbul | Says the reply or the next question out loud |

The models never do the sums. Our code works out each share in whole paise, so the shares always add up to what was paid.

## Run it

You need [Docker](https://docs.docker.com/get-docker/) and a [Sarvam API key](https://indus.sarvam.ai).

```bash
cp .env.example .env    # then put your key in .env
docker compose up --build
```

Open http://localhost:8000.

Browsers only allow the microphone on `localhost` or HTTPS, so to use it on a phone you need a deployed copy.

## Work on it

You also need [uv](https://docs.astral.sh/uv/) and Node 22 or later.

```bash
docker compose up -d db
uv run alembic upgrade head
npm --prefix web install
```

Then, in two terminals:

```bash
uv run uvicorn server.main:app --reload --reload-dir server
```

```bash
npm --prefix web run dev
```

Open http://localhost:5173.

## Work on the Android app

The app is in `app/`, built with [Expo](https://docs.expo.dev). You need Java 17, Google's [Android command line tools](https://developer.android.com/studio#command-line-tools-only), and an Android phone with USB debugging on.

The app talks to `localhost:8000` unless `app/.env` says otherwise, for example `EXPO_PUBLIC_SERVER=https://your-server`. `adb reverse` lets the phone reach the Mac's `localhost`, so skip it if you use a server that's online.

With the phone plugged in:

```bash
npm --prefix app install
~/Library/Android/sdk/platform-tools/adb reverse tcp:8000 tcp:8000
npm --prefix app run android
```

The first build is slow. After that, run `npm --prefix app start` and press `a`. Saving a file updates the phone. Build again only when you add a native library or change `app/app.json`. If Java 17 isn't from Apple silicon Homebrew, set `PAISAY_JAVA` to its folder.

## Test it

Tests use their own `paisay_test` database:

```bash
./init.sh         # every check that doesn't need Sarvam
./init.sh live    # also calls the real Sarvam: about 2 minutes and ₹6 of credit
npm --prefix app test && npm --prefix app run typecheck
```

## Deploy it

Any host that runs a Dockerfile and keeps WebSockets open. Set `DATABASE_URL` (Postgres) and `SARVAM_API_KEY`. The container updates the database each time it starts. Run a single copy.
