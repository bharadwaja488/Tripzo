# Tripzo · India travel planner

Plan one to seven days in India, compare estimated costs against a group budget, and change one day without replacing the rest of the itinerary.

[Open the live site](https://tripzo-omega.vercel.app) · [Plan a trip](https://tripzo-omega.vercel.app/plan)

**Next.js · React · TypeScript · Gemini API · Supabase Auth · PostgreSQL · Zod · Vitest · Playwright · Vercel**

## Try a three-day trip

1. Open **Plan a Trip** and choose **Try an example**. This fills in Ongole to Jaipur for two people. Select **Demo** for repeatable sample data, or **Gemini AI** for a generated itinerary.
2. Check the budget before generating. Two round-trip fares of ₹1,500 reserve ₹3,000 and leave ₹17,000 for the stay. The fare is an example supplied by the form. Travelers can enter their own estimate or leave it blank.
3. Choose **Generate My Itinerary**. Demo mode starts at ₹18,920 including fares. Open **Day 2**, regenerate it, and check that **Day 1** still starts at Amber Fort.
4. Choose **Optimize Budget**. Compare the revised estimate and the fixed fare line. Use **Print / Save PDF** to preview all three days, including the updated second day. Choose **Save as PDF** in the browser’s print dialog where supported.
5. Choose **Save Trip** and **Continue as demo traveler**. Reload **My Trips** and search for Ongole. Select **Upcoming**, then **Past** and **Clear filters** to see how the date range controls trip history.

The print view works without an account. It includes the route, every day’s stops and map links, daily estimates and the group budget. Fares appear once in the group estimate. Printing uses the current itinerary, including unsaved changes, and makes no additional AI request.

## Architecture

```mermaid
flowchart TD
    UI["Tripzo · Next.js and React"]
    UI -->|Search locally| Places["Indian postal directory"]
    UI -->|Plan or edit| API["Next.js planning routes"]
    API -->|Validated preferences| AI["Gemini"]
    AI -->|Structured response| Check["Zod and trip rules"]
    Check -->|Validated itinerary| UI
    UI -->|Demo saves| Local["Browser storage"]
    UI -->|Email or configured Google OAuth| Auth["Supabase Auth"]
    Auth -->|Session| UI
    UI -->|Save or load with session token| Trips["Trip API"]
    Trips -->|Verify user| Auth
    Trips -->|Owner filter| DB["PostgreSQL with row-level security"]
```

**Planning and saving are separate choices.** A traveler can generate a sample itinerary locally or request a plan from Gemini. Either kind of plan can be printed without signing in. The demo profile stores saves on the current browser. An account stores saves in PostgreSQL. Tripzo never switches storage modes automatically after an email error.

### Following a single edit

1. [The itinerary page](src/app/itinerary/page.tsx) sends the current trip and the selected day index to `POST /api/trips/regenerate-day`.
2. [The server](src/lib/gemini.ts) checks the index, reserves the original lodging amount and sends Gemini only the day request, preferences and stop names to avoid.
3. The server checks the three periods, rejects duplicates across days and rejects an edit that merely reorders the original stops. It replaces only the selected day in a copy of the plan.
4. The traveler reviews the new estimate and chooses whether to save. A failed edit leaves the existing plan intact. [The account API](src/lib/database.ts) verifies the session and uses the authenticated user ID for writes.

## How it works

| Part | Implementation |
| --- | --- |
| Place search | Two independent state filters and a shared directory of over 160,000 postal records. Search by name or PIN, use aliases such as Bangalore, or type an unlisted place. |
| Generation | A Next.js route validates preferences and sends a structured JSON request to Gemini. The API key stays on the server. Demo mode uses local sample itineraries. |
| Response checks | Zod checks the returned shape. Application code verifies destination, currency, duration and the order of daily stops. New Gemini plans must have distinct stop names and lodging for each night, with no extra stay on the departure day. Regeneration changes only the selected day and keeps the overnight estimate. |
| Cost calculation | TypeScript adds lodging, food, local transport, activity fees and miscellaneous costs. The app adds the group fare once, regardless of trip duration. |
| Optimization | Gemini receives the estimated cost and spending target. The server recalculates the proposed total and accepts only a reduction. If both attempts fail, the original itinerary stays available. |
| Saving | The public demo profile saves trips in the current browser. Optional Supabase integration supports email sign-in, password recovery and owner-scoped database access. Each itinerary save returns its own database ID, even if another tab saves at the same time. |

If Gemini returns repeated stops, a missing night or an incomplete response, Tripzo requests one correction when a retry is available. Stop names are compared after normalizing Unicode, spacing, punctuation and case. Different names for the same place can still slip through. If generation fails, **Generate a demo itinerary** uses the form details and clearly labels the result as sample data. Failed edits leave the existing itinerary intact.

A lower estimate may still exceed the budget. Tripzo shows the remaining amount or shortfall. Prices, opening hours, routes and availability need independent confirmation. Map links open searches or directions. Destination covers are AI illustrations.

### Code walkthrough

- [Place matching](src/lib/india.ts) indexes the first two characters of each locality and PIN once when the planner loads. Both fields share the index. A longer query searches one bucket, then applies region filters and prioritizes exact matches. This trades some memory for less work on each keystroke. One-character searches still use the original list.
- [Request handling](src/lib/server.ts) caps incoming JSON at 150,000 bytes as it streams in. Trip and place responses, including errors, use `private, no-store`. Each server instance tracks a rolling 60-second window per IP. Generating a trip, editing a day and optimizing a budget share 10 requests. Other protected endpoints have a separate allowance of 25 so a traveler can still save a plan. At the limit, HTTP 429 includes a `Retry-After` value in seconds. The server keeps at most 5,000 entries, removing the least recently accepted entry first. These counters reset on restart and do not coordinate across instances. A shared counter would be needed to enforce a service-wide quota.
- [Trip validation and arithmetic](src/lib/travel.ts) define the shared data model and totals used by the form, itinerary and saved trips.
- [Gemini integration](src/lib/gemini.ts) shares identical in-flight requests within a server instance. Up to two attempts share a 52-second deadline inside the browser’s 60-second limit. A single-day edit sends the relevant preferences and existing stop names to Gemini and requests just one day. If the first request stalls for 18 seconds, Tripzo can retry within the same overall deadline.
- [Itinerary screen](src/app/itinerary/page.tsx) handles day changes, cost comparisons and saving.
- [Tests](tests/unit.test.ts) cover invalid inputs, fare calculations, older trips, postal lookup, malformed model output, quota errors and timeouts. Automated Gemini tests mock the provider.

## Run locally

Use Node.js 22 or 24. The demo works without credentials.

```sh
npm ci
npm run dev
```

Open [localhost on port 3000](http://localhost:3000). Choose **Demo** for sample plans. A demo profile is shared by anyone using the same browser profile. Clearing site data removes those saves.

### Optional services

Copy `.env.example` to `.env.local` and configure only the services you need. Keep secrets out of Git. Restart the development server after editing variables. For Vercel, use the Next.js preset and redeploy after updating production variables.

- **Gemini** — Set `GEMINI_API_KEY` on the server. Set `GEMINI_MODEL` to a model supported by your account. The code defaults to `gemini-3.5-flash`. Check provider quotas and billing before use. AI mode sends preferences to Google. Day changes include existing stop names, and budget optimization includes the prior itinerary. The health endpoint reports key presence. Verify access by generating a plan labeled **Gemini itinerary**.
- **Supabase** — Apply [the migrations](supabase/migrations) in numeric order in a fresh project, enable email authentication, configure redirects and supply `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publishable key only). The server verifies bearer tokens and Postgres applies row-level security. Set the Supabase site URL to your deployment origin and allow the exact redirect URLs `https://tripzo-omega.vercel.app/trips` (confirmation) and `https://tripzo-omega.vercel.app/login` (password reset), adjusting the origin for other deployments. Open email links in the browser that requested them for PKCE. Never expose a service-role key. Configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) before offering confirmation and recovery emails to the public. Visitors can choose **Continue as demo traveler** to try saves on this device. Demo trips stay separate from account data.
- **Places** — `GOOGLE_PLACES_API_KEY` enables server-side candidate searches. Review provider display and attribution terms before enabling MapLibre with third-party results. The default map links work without this key.

### Verify cloud accounts

1. Create a trip as a guest, choose **Save Trip**, then register. If confirmation is required, open the email link in a second tab of the same browser. Return to the original tab and press **Continue**. If the email opened on another device, choose **Sign in after confirming elsewhere** in the original tab and enter the password to save the pending trip. Check that My Trips contains one copy. Reload and verify that renaming and saving edits update the same record.
2. Sign out, use a separate test account and check that the first trip is absent. Confirm that the second account sees no row when requesting the first account’s trip ID through the trip API.
3. Return to the first account and verify the trip is unchanged. Test **Forgot password?** and sign in with the new password.

[Tripzo checks](https://github.com/bharadwaja488/Tripzo/actions/workflows/tripzo.yml) runs two jobs on pushes to main. The first checks types, lint, unit tests and desktop and mobile demo journeys. The second starts a temporary Supabase instance on the runner and applies the SQL migrations. It uses no hosted account, production credentials or Gemini quota.

The [account tests](tests/accounts.spec.ts) use the local Mailpit inbox with email confirmation enabled. They also simulate restricted email delivery and rate limits, including a visitor choosing a browser save after a blocked signup. A traveler registers while saving a trip, opens the link in a second tab, returns to save, renames the trip and signs out. A second account tries to read, rename and delete that trip through both the Next.js API and Supabase directly. Testing both paths checks the application’s owner filters and the database’s row-level security independently. The owner signs back in and verifies the original title and total before deleting the test trip. At a 360-pixel mobile width, tests cover confirmation outside the original browser, saving once after sign-in, and password recovery. Recovery checks that mismatched passwords are rejected, the old password stops working and the new one signs in. These tests run with a disposable inbox. After changing production mail settings, verify delivery separately with a mailbox you control.

### Checks

```sh
npm run check
npm run lint
npm test
npm run build
```

For the Playwright journey, install Chromium with `npx playwright install chromium`, run a credential-free local server, and execute `npm run e2e` in another terminal. The suite targets desktop and mobile widths. Set `BASE_URL` to point to another test instance.

## India directory

The planner loads `public/india.bin` on demand. The gzip-compressed text contains locality, district, state index (see `src/lib/states.json`) and PIN separated by pipes. Adapted from india-pincode 2.5.9 (Deepak Kumar, MIT). Office type suffixes, duplicate rows, unknown states and invalid PIN formats were removed. Some places may be absent, use historical spellings or share a PIN. The finder accepts manual entries in Indian scripts too. The sightseeing suggestions in `src/lib/india.json` are illustrative.

Copyright (c) Deepak Kumar

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Optional Google sign-in

Create a Google OAuth web client with the Supabase project's Auth callback URL as the authorized redirect URI. Store its client ID and secret only in Supabase Auth's Google provider settings. Allow the exact Tripzo URL `https://tripzo-omega.vercel.app/login/google` in Supabase Auth redirect URLs before enabling the provider. Keep the existing email redirects.

The login page checks public provider availability. Google returns to a dedicated PKCE callback in the same tab. A cancelled login keeps the pending save for retry. The account suite simulates Google's redirect and uses a local Supabase session. Verify a real login, sign-out and a repeat login with an existing verified email before relying on it in a demo.
