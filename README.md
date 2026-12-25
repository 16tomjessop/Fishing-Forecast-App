# Fishing Journal

A phone app that tells you, for the South African coast: is it worth fishing off the beach, can the kayak get out through the surf and back, and which fish are likely to bite.

Built from the [Poobums-surf](https://github.com/16tomjessop/Poobums-surf) forecast. Plain HTML, CSS and JavaScript with no build step and no account. Forecasts come from [Open-Meteo](https://open-meteo.com), free for non-commercial use.

## Put it online

1. In this repository, open **Settings → Pages**.
2. Choose **Deploy from a branch**, then `main` and `/ (root)`, and save.
3. After a minute or two it is at `https://16tomjessop.github.io/Fishing-Forecast-App/`.
4. On the phone, open that link and choose **Share → Add to Home Screen** (iPhone) or **Install app** (Android).

## Run it on a computer

```bash
python3 -m http.server 8000     # then open http://localhost:8000
node --test tests/*.test.js     # checks the scoring
```

## How it decides

- **Kayak:** open-sea swell is adjusted for the way the beach faces and its shelter, then turned into a breaking height. That, the wind, gusts and tide are checked for every hour of a three hour trip, including the way back in. The limits are cautious ones.
- **Beach:** wind for casting, working water, tide, light and rain, with warnings for lightning and big sets.
- **Fish:** listed from most to least likely. It counts the season on that coast, how well the day suits the fish, and what the wind, rain, swell and water did in the three days before.

The reasoning and sources are in [docs/RESEARCH.md](docs/RESEARCH.md).

## Make it fit your water

| To change | Edit |
|---|---|
| Spots: position, which way they face, shelter, and the fish a spot is mainly for | `js/spots.js` |
| Fish: seasons, what they like, bait, limits | `js/species.js` |
| Kayak limits and scoring | `js/engine.js` |

If the app says "Don't launch" on days that are fine, lower that spot's `shelter`, or the limits in `js/engine.js`. If it says "You can launch" when you would not, raise `shelter`.

## Limits

- The forecast sees the open sea in blocks of several kilometres, not the sandbank in front of you. **Look at the water before you launch.**
- Spot positions, facings and shelter values are estimates until someone who fishes there checks them.
- Tides are modelled, not from a tide table. Water colour is a guess from rain, wind and swell.
