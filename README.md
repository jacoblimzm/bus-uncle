# Bus Uncle

A glanceable bus arrival times app for Singapore. Built to sit on a table as an always-on display, and to work just as well on your phone.

## Features

- **Live arrival times** for up to 4 pinned bus stops, auto-refreshing every 20–30 seconds
- **Custom stop names** — call it "Home", "Office", or anything you like
- **Search** for stops by name, road, or current location
- **Always-on tablet layout** — 2×2 grid in landscape, large text readable from across the room
- **Light / dark mode** — follows your OS preference, with a manual toggle
- **Screen wake lock** — keeps the display on when used as a dashboard (iOS Safari 16.4+, Chrome)

## Data sources

- Stop data: [sgbusdata](https://github.com/cheeaun/sgbusdata) via `data.busrouter.sg`
- Live arrivals: [arrivelah](https://github.com/cheeaun/arrivelah) via `arrivelah2.busrouter.sg`
- Both are public APIs. No API key required.

## Running locally

No build step. Open `index.html` directly in a browser, or serve with any static file server:

```bash
npx serve .
```

## Deployment

Hosted on Cloudflare Pages. Every push to `main` auto-deploys.

- Build command: *(none)*
- Output directory: `/`
