# Jota

A protein-first iOS app: set a daily protein range, log what you eat in seconds, and build consistency.

| Path | What it is |
| --- | --- |
| `apps/mobile` | React Native (CLI, no Expo) iOS app with a WidgetKit extension |
| `apps/web` | Marketing site (Next.js): landing page, privacy, support, terms, account deletion |
| `apps/api` | Vercel Functions: food search proxy, AI photo estimates, RevenueCat webhook |
| `packages/domain` | Pure TypeScript business rules (protein range, totals, streaks, reminders) shared by both |
| `supabase` | Postgres schema, RLS policies, storage bucket, local config |

Secrets (OpenAI, Supabase service role, USDA, RevenueCat webhook auth) live only in the API's environment. The app ships with the Supabase anon key and the RevenueCat public SDK key only.

## Prerequisites

- Node 22+ and npm 10+ (the repo is an npm workspaces monorepo)
- Xcode 16+ with an iOS 17+ simulator, CocoaPods
- A Supabase project, a Vercel account, a RevenueCat project, an OpenAI API key, and a free USDA FoodData Central key (https://fdc.nal.usda.gov/api-key-signup)

## Setup

```sh
npm install            # run at the repo root; installs every workspace
npm run build:domain
npm test               # domain, api, and mobile unit tests
npm run typecheck
npm run lint
```

From the root, `npm run start`, `npm run ios`, `npm run pods`, `npm run web` and `npm run build:web` forward to the mobile app. Use `-w <workspace>` to run any other workspace script, e.g. `npm run dev -w @jota/api`.

### Supabase

1. Create a project, then apply `supabase/migrations/*` (`supabase db push`, or paste into the SQL editor).
2. Auth: enable **Anonymous sign-ins** and **Manual linking**, and enable the **Apple** provider with your Services ID / bundle id `app.jota.ios`.
3. The migration creates the private `meal-photos` storage bucket and all RLS policies.

### API (Vercel)

1. Create a Vercel project with root directory `apps/api` (the `vercel.json` build command builds `packages/domain`).
2. Copy the keys from `apps/api/.env.example` into the project's environment variables.
3. Deploy, then check `GET /api/health`.
4. In RevenueCat, add a webhook to `https://<your-api>/api/webhooks/revenuecat` with the Authorization header set to `REVENUECAT_WEBHOOK_AUTH`.

Food data comes from USDA FoodData Central (search and details) and Open Food Facts (barcodes). Both are free; a FatSecret adapter can be added behind the same `FoodProvider` interface in `apps/api/lib/foods`.

### iOS app

```sh
cd apps/mobile
cp .env.example .env              # fill in the public values
JOTA_TEAM_ID=XXXXXXXXXX npm run xcode:configure   # bundle ids, iOS 17, entitlements, widget target
npm run pods
npm start                         # Metro
npm run ios                       # or open ios/Jota.xcworkspace
```

`ios/scripts/configure_xcode.rb` is idempotent. It sets the app (`app.jota.ios`) and widget (`app.jota.ios.widget`) bundle ids, the App Group `group.app.jota`, Sign in with Apple, and embeds the `JotaWidget` extension. Register the App Group and both bundle ids in your Apple Developer account.

#### Subscriptions

Create an entitlement (default id `pro`) and an offering with monthly and annual products in RevenueCat. Give both App Store products a 7-day free introductory offer. The paywall reads prices and the trial from the offering; nothing is hard-coded. In debug builds you can skip the paywall from the paywall screen or Profile → Developer. The paywall is off unless `PAYWALL_ENABLED=true` (or `1`) in `apps/mobile/.env`; when off, RevenueCat is never configured, onboarding goes straight to the app, and Profile hides the subscription rows. If `REVENUECAT_IOS_API_KEY` is empty, the app also runs without a paywall.

### Marketing site

The public website lives in `apps/web` (Next.js). It is separate from the React Native web build.

```sh
npm run site          # http://localhost:3000
npm run site:publish  # export apps/web and copy it into apps/api/public
```

The same Vercel project (root directory `apps/api`, https://jhota.vercel.app) serves both. Its build exports the marketing site into `apps/api/public`, so `/`, `/privacy`, `/terms`, `/support`, and `/delete-account` are the website. `/api/*` and `/dev/search` stay the API. Do not change that project's root to `apps/web`: one project would replace the other. `jota.app` is not this site. Empty legal, store, and social fields are listed in `apps/web/PRELAUNCH.md`.

### Web app

The same app runs in the browser through React Native for Web, bundled with webpack.

```sh
cd apps/mobile
npm run web                       # http://localhost:8080 (add ?devSeed for demo data)
npm run build:web                 # static build in apps/mobile/web-build/
```

The web build reads the public values from `apps/mobile/.env`. To let it call the API, set `WEB_ALLOWED_ORIGINS` in the Vercel project (for example `http://localhost:8080,https://app.example.com`).

Native-only features have `.web.ts(x)` stand-ins:
- Data is stored in `localStorage` instead of MMKV.
- Barcodes are typed in instead of scanned.
- Reminders, Sign in with Apple, subscriptions and widgets are hidden, so the paywall never shows on web.
- Photo logging uses the browser's file picker.

Browser URLs use the deep-link paths, e.g. `/progress`, `/log/quick-add` or `/day/2026-10-11`.

#### Deep links

`jota://today`, `jota://progress`, `jota://log`, `jota://log/quick-add`, `jota://log/photo`, `jota://log/search`, `jota://log/set-total`, `jota://log/barcode`, `jota://day/YYYY-MM-DD`. Widget links append `?src=widget` for attribution.

## How it works

- **Offline-first.** All data lives in a persisted local store (MMKV) and syncs through an outbox to Supabase when online. Rows use client-generated UUIDs, so retries are safe.
- **Accounts.** Every install gets an anonymous Supabase user. Sign in with Apple links to that same user, so data and the subscription carry over.
- **Daily total.** The day's total is the sum of its logs, unless the user sets the day's total manually (`daily_overrides`). In that case the override wins and the logs are kept.
- **Goal.** The suggested range is 0.7–1.0 g per lb, rounded to the nearest 5. Reaching the minimum counts as hitting the goal. A custom range is never overwritten without confirmation.
- **Weekly adaptive range (opt-in).** Toggleable under Profile → Preferences (`adaptive_range`, off by default). See below for the full rules, caps, and scenarios.
- **Reminders.** A 2 PM nudge if nothing is logged, plus 4 PM and 7 PM reminders of how much protein is left. The schedule is re-planned whenever data changes.
- **AI photos.** The photo is uploaded to private storage, and the API asks OpenAI for structured item estimates. The user reviews and edits everything before anything is logged. Analytics never include photo contents, food names, or typed text and yea.

### Weekly adaptive protein range

When **Weekly adaptive range** is turned on, today's daily protein range shifts up or down based on how far behind or ahead you are across the current **Monday–Sunday** week (`packages/domain/src/adaptiveRange.ts`).

#### Rules, cap, and floor

- **Reset:** Every **Monday** starts fresh at your base range (`delta = 0`). Balances never carry across weeks.
- **Two-way banking:** Falling behind bumps today's range up; getting ahead eases today's range down. The band width (`base.max - base.min`) stays the same.
- **Spread across remaining days:** Let `weeklyBalance` be the sum of `(dayTotal - dayBaseMin)` across completed **logged** days earlier in the current Monday–Sunday week, and `daysRemaining` be the days left in the week including today (`1..7`). The raw daily shift is `round(-weeklyBalance / daysRemaining)`.
- **Unlogged days are skipped:** If you didn't log anything on a prior day, it is ignored rather than treated as `0g` so a missed day doesn't dump a full-day deficit onto the rest of the week. An explicit `0g` manual total override *does* count as logged.
- **Safety cap (max bump up):** `min(round(baseMin * 0.25), 35)` grams. On a 140–160g base goal, the maximum bump is **+35g** (175–195g). On an 80–100g goal, it scales to **+20g** (100–120g).
- **Safety floor (max ease down):** `min(round(baseMin * 0.20), 30)` grams, and the adjusted minimum never drops below **30g**. On a 140–160g base goal, the maximum ease is **−28g** (112–132g). On an 180–200g goal, it caps at **−30g** (150–170g).
- **Goal Hit, streaks, and widgets:** When enabled, Goal Hit, streaks, the Today screen, and Home/Lock Screen widgets all use the adjusted range for each day. Mid-week base goal changes compare prior days against the base goal active on those days (`goalChanges`).

#### Example scenarios (base goal: 140–160g)

1. **Falling behind early:** Monday you eat **100g** (−40g). Tuesday (6 days left) shifts `+7g` to **147–167g** (`Adjusted +7g · 40g behind this week`). If you eat **150g** Tuesday (+10g over base), your balance improves to −30g and Wednesday (5 days left) shifts `+6g` to **146–166g**. Eating **170g** Wednesday brings your balance to 0g, so Thursday returns to **140–160g**.
2. **Getting ahead:** Monday you eat **185g** (+45g). Tuesday (6 days left) eases `−8g` to **132–152g** (`Adjusted −8g · 45g ahead this week`). Eating **135g** Tuesday counts as Goal Hit and keeps your streak alive.
3. **Missed / unlogged day:** Monday you eat **140g**, Tuesday you don't log at all. Wednesday skips Tuesday, keeping your balance at 0g and your range at **140–160g**.
4. **Heavy deficit late in the week (cap):** Mon–Fri you average 110g (−150g behind). Saturday (2 days left) would ask for +75g uncapped, so the **+35g cap** holds Saturday and Sunday at **175–195g**. Monday resets to **140–160g**.
5. **Large surplus early in the week (floor):** Monday you eat 300g (+160g ahead). Even late in the week, the **−28g floor** holds your range at **112–132g** so the app never tells you to skip protein.
6. **Retroactive edit or toggle:** Adding a forgotten meal to Tuesday immediately recalculates Wednesday's range and updates the widget. Turning the toggle off immediately returns Today, streaks, and widgets to your base **140–160g**.
