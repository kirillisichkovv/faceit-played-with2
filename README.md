# FACEIT Played-With Finder

Your FACEIT stats plus everyone you've played with.

- **Dashboard:** level progress, current / peak / lowest elo, elo chart, recent form vs all-time, hall of fame (best teammate, lucky charm, bad omen, nemesis, favourite victim, arch-rival, longest friendship), map pool with elo per map, habits (prime-time heatmap, session fatigue, tilt meter, solo vs party), playstyle and personal records.
- **Players:** fuzzy nickname search (numbers/leetspeak, symbols, accents, Cyrillic look-alikes, typos, old nicknames), exact lookup and profile links. Lists: most played, recent, best duo, rivals.
- **Player page:** verdict, their level/elo, synergy (your win rate, K/D, ADR and elo with/against them vs your usual), head to head, activity, maps, every match with filters, sorting, elo change and both rosters.

## Deploy (Vercel)
1. Import this repo in Vercel (preset "Other", no build).
2. Add `FACEIT_API_KEY` = a **Server side** key from https://developers.faceit.com.
3. Deploy.

Elo history comes from the unofficial faceit.com stats endpoint (no key). If it ever stops working, elo-based stats hide and everything else keeps working.

## Run locally
```
node server.js YOUR_FACEIT_API_KEY
```
Open http://localhost:5173

## Files
- `index.html`, `app.css`, `app.js` — the app
- `api/faceit.js` — serverless proxy (adds the key; only allows the endpoints the app uses)
- `server.js` — local runner
