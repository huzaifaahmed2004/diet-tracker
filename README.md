# Diet Tracker

Personal calorie and protein tracker, focused on weight gain.
Next.js + Tailwind, Firebase (Google login + Firestore), Gemini for AI meal logging, hosted on Vercel.

## Phase 1

- Google sign-in, limited to the emails in `ALLOWED_EMAILS`
- Onboarding: age, sex, height (ft/in or cm), weight, activity, goal and pace
- Daily targets worked out in code (no AI): Mifflin-St Jeor BMR × activity = TDEE, plus a surplus of pace × 7,700 / 7 kcal.
  Protein is 1.8 g/kg when gaining, fat is 25% of calories, and carbs make up the rest.
- Today screen with calorie ring and macro bars
- Settings: accent colour (presets + custom, synced to Firestore), edit profile, server check, sign out
- Dark theme, responsive (bottom tabs on mobile, sidebar on laptop), installable as a PWA

## Phase 2

- `POST /api/parse-meal`: verifies your login, then asks Gemini (structured JSON output) to split what you ate into
  items with kcal, protein, carbs, fat and a confidence level. Tuned for desi food and Roman Urdu.
- Review screen (bottom sheet on phones, dialog on laptops): edit, remove or add items, re-analyze, then save
- Meals saved to `users/{uid}/meals`, today's totals fill the ring and macro bars, delete with confirmation
- Model is set by `GEMINI_MODEL` (default in `src/lib/gemini.ts`). If Gemini is overloaded (503) it retries,
  then falls back to `GEMINI_FALLBACK_MODEL`

## Phase 3

- **My foods**: press "Remember" on an item in the review screen to save its values. The server sends your saved foods
  to Gemini, which reuses your numbers when that food comes up again. The most used ones appear as one-tap chips under
  the meal box (no AI call). Manage them in Settings.
- **History** tab: step through days or pick a date, see that day's totals and meals, add meals you forgot to log,
  and a 7-day chart of calories against your target (green 95%+, amber 75–95%, red below)

## Phase 4

- **Weigh-ins**: one per day (saving again replaces it), from Today or Progress; back-fill past dates on Progress.
  Your first weigh-in (or onboarding) marks the start of the plan.
- **Progress page**: weight chart with daily weigh-ins, the 7-day average and the planned path (hover for values),
  current weight, change since start, 3-week trend, and a weekly table of average weight and calories.
- **Target check** (`src/lib/progress.ts`): fits a straight line through the last 21 days of weigh-ins and compares the
  rate with your plan.
  - On track (within ±0.1 kg/week): keep the target.
  - Behind/ahead but you ate under/over target (more than 10% off): eat the target first; the target stays.
  - Behind/ahead while eating close to target: suggests ±100–250 kcal (gap × 7,700 ÷ 7, in steps of 50).
    Applying it also moves your profile weight to the current average. At most once every 14 days; total calibration
    is capped at ±800 kcal.
  - Needs 4+ weigh-ins over 10+ days and meals logged on 7+ days in the window.

## Phase 5

- **Photo logging**: the camera button in the meal box takes or picks a photo. It's shrunk in the browser (max 1280 px
  JPEG), sent to Gemini with any note you add, and never stored. "Analyze again" in review reuses it.
- **Close the gap** (Today, from 5 pm, when 250+ kcal short; earlier via "Ideas to reach your target"): quick combos
  from common calorie-dense foods and your saved foods (`src/lib/suggestions.ts`), or "Ask Gemini" for three ideas based
  on what you ate today (`POST /api/suggest`). "Log" opens the review screen with it filled in.
- **Evening reminder** (Settings): web push through Firebase Cloud Messaging (installation-ID based).
  `public/sw.js` shows the notification. `vercel.json` runs `GET /api/cron/evening-nudge` daily at 15:00 UTC (8 pm in
  Pakistan); it sends "You're X kcal short" with an idea when you're 300+ kcal short, or a log reminder when nothing
  is logged. Needs `NEXT_PUBLIC_FIREBASE_VAPID_KEY` and `CRON_SECRET`. On iPhone, add the app to the Home Screen first.
  Vercel Hobby runs cron jobs once a day and may start them anywhere within the scheduled hour.

## Run it locally

```bash
npm install
copy .env.example .env.local   # Windows (macOS/Linux: cp)
# then fill in .env.local
npm run dev
```

Open http://localhost:3000.

## Firebase setup

1. **Authentication → Sign-in method → Google**: enable it.
2. **Firestore Database**: create it, then paste `firestore.rules` into the Rules tab and publish.
3. **Project settings → Service accounts → Generate new private key**: copy `project_id`, `client_email` and
   `private_key` into the `FIREBASE_ADMIN_*` variables. Never commit this file.
4. After the first deploy: **Authentication → Settings → Authorized domains** → add `your-app.vercel.app`.

## Deploy to Vercel

1. Push the project to GitHub and import it in Vercel.
2. Add every variable from `.env.example` under Settings → Environment Variables.
3. Deploy, then add the Vercel domain to Firebase's authorized domains (step 4 above).
4. Open the app → Settings → **Test server connection** to confirm the Admin keys work.

## Data layout (Firestore)

```
users/{uid}
  profile   { name, age, sex, heightCm, weightKg, activity, goal, paceKgPerWeek }
  targets   { bmr, tdee, adjustment, kcal, proteinG, fatG, carbsG }
  settings  { accent }
  meals/{id} { date, mealType, rawText, items[], totals, createdAt }
  savedFoods/{key} { name, quantity, kcal, proteinG, carbsG, fatG, useCount }
  weights/{date} { date, kg, createdAt }
  plan { startDate, startWeightKg }, calibrationKcal, lastCalibratedOn   (on users/{uid})
  push { enabled, fids[], timeZone }                                     (on users/{uid})
```

## Project map

```
src/app/page.tsx               login
src/app/onboarding/            first-time profile setup
src/app/(app)/today|history|progress|settings
src/app/api/me/route.ts        verifies the Firebase ID token (pattern for the Gemini routes)
src/lib/targets.ts             calorie and macro maths
src/lib/theme.ts               accent colour logic
src/lib/firebase.ts            client SDK
src/lib/firebase-admin.ts      server SDK (API routes only)
src/components/providers.tsx   auth state + live user document
```

