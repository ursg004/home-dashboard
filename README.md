# Home dashboard

Panels that each computer can move and resize independently: weather radar, today's and weekly weather, family and work calendars, Blues and Chiefs schedules, a shared to-do list with reminders, and a Life360 placeholder.

## How it deploys
Cloudflare Workers Builds is connected to this repo. Every push to `main` runs `npx wrangler deploy` and the dashboard updates within a minute or two.

- `public/index.html` is the whole page. Defaults (location, calendars, teams) are in `DASH_DEFAULTS` near the top.
- `src/worker.js` handles `/api/calendar`, `/api/todos` and `/api/zip`.
- `wrangler.jsonc` holds the Worker name and the KV binding.

## Secrets (set in Cloudflare, never in this repo)
`DASH_KEY` (passcode), `CAL_FAMILY`, `CAL_WORK` (calendar ICS links). Wrangler keeps them on each deploy.

## Updating
Edit files on `main` (or ask Claude). Cloudflare redeploys on every push.
