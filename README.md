# Tripzo · Pick. Plan. Go.

Plan one to seven days across India, compare group costs and keep editable itineraries.

[Try the public demo](https://tripzo-pick-plan-go-bn.craftycat4096.chatgpt.site) · No API key or credit card needed. The public site uses sample data and local browser storage. Gemini is optional for self-hosting.

## Run locally

Use Node 22 or 24. Run `npm ci`, then `npm run dev` and open http://localhost:3000.
No credentials are needed for the demo. Select **Plan My Trip → Try an example → Generate My Itinerary**. Change a day, optimize costs, save, continue as demo traveler and open My Trips. Signing out hides the list, but anyone with this browser profile can resume it. Clearing site data deletes demo saves.

## Enable the backend

Copy .env.example to .env.local, configure only the services you need and restart. Never commit credentials. The public demo uses a server-side Worker for Gemini and browser storage for demo trips. It shares the same planning code with the Next.js routes. Configure GEMINI_API_KEY as a runtime secret and redeploy to activate it. Supabase and Places require the Node build. For a Node host such as Vercel set FULL_STACK=1 in the build environment before running `npm run build`, then `npm start` for a local production server. The downloadable project defaults to a Node build without the private host manifest. Keep the public demo keyless to prevent provider charges. Protect any deployment with live API keys and configure provider quotas before exposing it.

- GEMINI_API_KEY enables server-side generation, single-day replacement and optimization. GEMINI_MODEL defaults to gemini-3.5-flash. Check model availability in your account. Errors leave the previous plan intact. Without a key, the planner uses sample conversion rates and illustrative group costs. The India finder supports free entry or postal lookup, plus 111 destinations with named stops. Other days and destinations use flexible map searches. Seven-day plans rotate stops when alternatives run out.
- Run supabase/migrations/001_tripzo.sql once in a fresh Supabase project. Enable email authentication, set the site URL and allowed redirects, then supply NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (publishable client key only). Each request verifies a bearer token. Postgres enforces ownership with RLS. Demo data is separate.
- GOOGLE_PLACES_API_KEY enables server-side text searches. Results are candidate matches, not guarantees. Without it, map links open searches. Before enabling live maps review Google Maps Platform display and attribution terms for your region. Use a compatible provider for MapLibre where Google results cannot be displayed on third-party maps. Replace community OSM tiles with a licensed production service at scale.
- Review quotas and billing before enabling external APIs. No booking prices or live exchange rates. See photos.md for image sources. All destination covers are AI illustrations.

## Verify Gemini

1. Create a key in [Google AI Studio](https://aistudio.google.com/apikey). Check your quota and billing settings. Store it as GEMINI_API_KEY in .env.local for development or in the hosting secret settings for a deployed server. Keep it out of client variables, logs and Git.
2. Restart the server. GET /api/health returns a gemini flag for key presence. Only a successful generation proves the key works.
3. In Plan a Trip, choose Gemini AI, use the Jaipur example and generate. Check the Gemini itinerary label. Regenerate Day 2 and compare the other days. Optimize Budget accepts a new plan only if its recalculated total is lower.
4. Demo mode works without any provider call. Tests mock the provider. They verify request structure and response handling independently of a paid account.

## Structure

Next.js App Router, strict TypeScript, React Hook Form, Tailwind CSS, Lucide, Motion, Radix Dialog and custom styles. src/app contains routes and screens. src/lib separates schemas, arithmetic, demo data, API clients and server services. MapLibre loads on demand. Costs derive from five categories including the sum of daily stop costs.

GET /api/health checks server availability. POST /api/trips/generate takes {p}. POST /api/trips/regenerate-day takes {trip,index} with a zero-based index. POST /api/trips/optimize-budget takes {trip}. GET/POST /api/trips lists or creates. GET/PATCH/DELETE /api/trips/[id] accesses one owner-scoped record. PATCH accepts {title} or a trip. Writes return the refreshed list.

## Verify and extend

Run `npm run lint`, `npm run check`, `npm test`. For browser tests install Chromium with `npx playwright install chromium`, start a credential-free dev server, then run `npm run e2e`. Set BASE_URL for a different origin. Tests use throwaway browser contexts.

Before production, verify two-account isolation with real Supabase sessions, test provider quotas and timeouts, use a shared rate limiter behind a trusted proxy, paginate long lists, and audit accessibility and mobile performance.

**Resume** — Built a responsive Next.js and TypeScript travel planner with structured Gemini integration, programmatic budget calculations, editable daily itineraries, and Supabase authentication and row-level security. Tested itinerary validation and budget logic with Vitest.

## India directory

The planner loads public/india.bin on demand. This is gzip-compressed text with locality, district, state index (see src/lib/states.json) and PIN separated by pipes. Adapted from india-pincode 2.5.9 (Deepak Kumar, MIT). Office type suffixes, duplicate rows, unknown states and invalid PIN formats were removed. This is a postal directory, not a census. Some locations may be absent, have historical spellings or share a PIN. The finder accepts manual entries in Indian scripts too. src/lib/india.json holds unverified sightseeing suggestions.

Copyright (c) Deepak Kumar

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
