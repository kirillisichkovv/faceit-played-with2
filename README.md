# FACEIT Played-With Finder

Look up whether you've played with someone on FACEIT, and see every match you played together.

## Setup (one time)
1. Install Node.js 18 or newer (https://nodejs.org).
2. Get a FACEIT API key: https://developers.faceit.com → log in → App Studio → create an app → API Keys → create a **Server side** key.

## Run
```
node server.js YOUR_FACEIT_API_KEY
```
Then open http://localhost:5173

## How it works
- Enter your nickname or profile link. Your full match history is downloaded once and cached in the browser; "Check for new matches" only fetches new ones.
- Search box:
  - typing = fuzzy search over everyone you've played with (handles numbers/leetspeak like n1k0 ↔ niko, symbols, accents, some Cyrillic look-alikes, small typos, and old nicknames)
  - Enter = also asks FACEIT for that exact nickname, so you find players who renamed, or get told clearly that you never played with them
  - paste a profile link (https://www.faceit.com/en/players/NAME) + Enter = jumps straight to that player
- Player view: games together, record as teammates and against them, and a list of every match with map, score, both K-D lines and a link to the match room.
