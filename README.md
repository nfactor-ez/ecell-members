# E-Cell MIT — Member Operations

A mobile-first internal operations portal for filling publicity slots, marking attendance, and tracking verified contributions. The visual system is derived from the current E-Cell MIT public site—Space Grotesk, near-black surfaces, monochrome glass, and the official mark—without copying the marketing layout.

## Access model

| Tier | Expected count | Access |
|---|---:|---|
| Board | 15 | Full admin, create slots, manage members and mark attendance for Executives only |
| Executive | 120 | Fill slots; mark attendance and review publicity counts for Associates on assigned publicity slots |
| Associate | 120 | Fill/release own slots and view publicity done counts in the overview |

There is no public registration. A Google account is linked only when its verified email already exists in `members` and is active.

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Authentication fails closed when Supabase is not configured. For a local UI-only preview, explicitly set `NEXT_PUBLIC_ENABLE_DEMO_MODE=true`; never enable it in production.

## Supabase setup

1. Create a Supabase project and apply every file in `supabase/migrations` in numeric order. Migrations `002` and `005` add the supplied Board emails and initial Executive account for Google access. Migration `004` adds private phone storage.
2. Do not run `supabase/seed/seed.sql` in production. It exists only for an explicitly enabled local demo.
3. Copy `.env.example` to `.env.local` and add the project URL and anon key. Keep the service-role key server-only.
4. In Google Cloud, create a Web OAuth client and set its authorized redirect URI to `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`.
5. In Supabase Auth, enable Google with that client ID/secret. In Supabase URL Configuration, add:
   - local redirect: `http://localhost:3000/auth/callback`
   - production redirect: `https://YOUR_DOMAIN/auth/callback`
   - production Site URL: `https://YOUR_DOMAIN`
6. Set `NEXT_PUBLIC_APP_URL` to the exact deployed origin. Keep `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`.
7. Import later approved emails through a server-side Board action. Normalize with `lower(trim(email))`; never create auth identities from the browser.

The migrations include atomic `fill_publicity_slot`, `release_publicity_slot`, `mark_attendance`, `finalize_slot_attendance`, and Board-only `create_publicity_slot` RPCs. Slot row locks prevent the final seat from being assigned twice; per-member advisory locks and an overlap range check prevent simultaneous conflicting fills.

## Deploy

1. Push the repository without `.env.local`; it is ignored by Git.
2. Import it into Vercel and add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_APP_URL`, and `NEXT_PUBLIC_ENABLE_DEMO_MODE=false` in the Production environment.
3. Set `NEXT_PUBLIC_APP_URL` to the final HTTPS origin, with no trailing slash, then deploy.
4. Add `https://YOUR_DOMAIN/auth/callback` to Supabase Auth → URL Configuration → Redirect URLs and set the Site URL to `https://YOUR_DOMAIN`.
5. Keep the Google OAuth redirect URI in Google Cloud as `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`. The app callback belongs in Supabase, not in the Google OAuth client.
6. Sign in with one of the three preapproved accounts and verify the role shown in the header before sharing the link.

Production mode reads members, slots, fillings, attendance, announcements, and audit activity directly through Supabase RLS. When the database is empty, the UI displays empty states instead of fictional members or statistics.

## Importing the full member database

Use `supabase/import/member-roster-template.csv` as the handoff format:

| Column | Required | Notes |
|---|---|---|
| `full_name` | Yes | Member’s official display name |
| `email` | Yes | Lowercased Google login email; duplicates are rejected during validation |
| `phone` | Optional | Stored in the private contact table, not exposed in the public directory |
| `department` | Yes | Departments are created once and linked by ID |
| `tier` | Yes | `executive` or `associate`; Board accounts remain separately controlled |

When the roster arrives, validate email format, normalize email and phone values, detect duplicates, create missing departments, then upsert `members` by email and `member_private_contacts` by member ID. Import through the Supabase SQL Editor or a server-only Board action—never from a browser with a privileged key. Members do not need Auth accounts created in advance; the first verified Google login securely links the preapproved email.

Profile photos come automatically from each member’s verified Google identity.

## Key workflows included

- Responsive publicity-slot filling with capacity, participant visibility, conflict checks, and instant release
- Associate/Executive/Board permission-aware navigation
- Executive attendance desk where closing attendance automatically marks every unmarked filled Associate absent
- Category, date and timing selector lets seniors load attendance for any publicity slot
- Role-scoped publicity performance: Board sees verified counts for Executives; Executives see verified counts for Associates
- Final attendance cannot be changed back to present; authorized seniors may only correct absent to excused, with an audit entry
- Two WhatsApp-ready messages: a before-publicity filled-member list and an after-publicity present/absent/excused report
- Expanded slot cards show the full filled-member roster to all approved members
- Publicity-done counts by category, categorized Board/Executive/Associate directory, photo and LinkedIn-ready profiles, notifications, and Board controls
- Normalized PostgreSQL schema, RLS, email preapproval linking, immutable attendance history, and audit logs
- Critical booking-rule unit tests
- Three recurring SP publicity slots are generated daily at 6:30 PM, 7:30 PM, and 8:30 PM IST with a rolling 30-day schedule
- Board members can create extra SP, Classroom, or MAHE slots and cancel individual slots without deleting booking or attendance history

## Verification

```bash
npm test
npm run build
```

All timestamps are stored as `timestamptz` and should be rendered in `Asia/Kolkata` in the UI. Never expose `SUPABASE_SERVICE_ROLE_KEY` to client code.
