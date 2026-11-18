# JOTA marketing site

Next.js site for the public JOTA pages: home, privacy, support, terms, and account deletion.

```sh
npm install
npm run dev
```

From the repo root, `npm run site` does the same thing.

## Deploy

The API Vercel project (root `apps/api`, https://jhota.vercel.app) publishes this site on deploy. `npm run site:publish` from the repo root writes the static export into `apps/api/public`. Pages live at `/`, `/privacy`, `/terms`, `/support`, and `/delete-account`. `/api/*` and `/dev/search` stay the API. Do not point a second Vercel project at `jhota.vercel.app`. `jota.app` is not connected.

No secrets belong in this app. Public values live in `src/config/site.ts`.

## Before the App Store submission

Read `PRELAUNCH.md`. The same open items render at the bottom of the privacy, terms, and account deletion pages.
