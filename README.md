# किसने खाया? (Kisne Khaya?)

Snap the restaurant bill. Everyone opens one link and says what they ate, in their own language. The app matches each claim to the bill, calls out whatever nobody owned up to, and splits what was *actually paid*, so an app discount that isn't on the printed bill still reaches everyone fairly.

Built for the Sarvam Year-End Hackathon.

## How it works

1. **Read the bill.** Document AI turns a photo into items, quantities, taxes and the total. If the items don't add up to the printed bill, the app says so.
2. **Claim your food.** "Biryani meri, naan do mere, paneer sabne share kiya." Saaras transcribes it, using the dishes and friends' names as hints. Sarvam-105B matches it to bill lines, including corrections like "nahi, coke Priya ka tha".
3. **Call it out.** Unclaimed items are stamped लावारिस. Bulbul announces them in any of 11 languages.
4. **Settle.** Each person gets their exact share and a UPI link to whoever paid.

| Sarvam product | Job |
| --- | --- |
| Document AI (Extract) | Bill photo to line items |
| Saaras v4 | Voice claims to text |
| Sarvam-105B | Text to claims on bill lines, and the call-out line |
| Bulbul v4 Flash | The call-out voice |

No model does any arithmetic. [app/split.py](app/split.py) works in whole paise, and shares always add up to the amount paid.

## Run it

You need [uv](https://docs.astral.sh/uv/) and a [Sarvam API key](https://indus.sarvam.ai).

```bash
cp .env.example .env    # then put your key in .env
uv run uvicorn app.main:app --port 8010
```

Open http://localhost:8010. Without a key, the sample bill still works by tapping.

Browsers only allow the microphone on `localhost` or HTTPS, so friends' phones need a deployed copy.

```bash
uv run pytest
```

## Good to know

- Anyone with a table's link can see and edit it.
- Bill photos and voice notes go to Sarvam and aren't stored by this app. Names, items, claims and any UPI ID are kept in a local SQLite file.
- Taxes and discounts are spread in proportion to what each person ate. A bill that taxes alcohol and food differently will be slightly off.
- Run a single server process. Tables aren't built to be shared between several.
