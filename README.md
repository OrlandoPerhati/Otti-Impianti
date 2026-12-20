# Otti Impianti

Work reports, job sites and warehouse stock for a small electrical installation company in Italy.

*App interna per rapportini di lavoro, cantieri e magazzino.*

Technicians record their working day on their phone: hours, job site, materials used and photos of the finished work. The owner reviews each report, and approving it is what takes the materials out of the warehouse. The same code runs as a website and can be built as an iPhone or Android app.

It's live at [otti-impianti.expo.app](https://otti-impianti.expo.app), but there's no public sign-up: the company creates every account.

## Features

**For technicians**

- Daily report: work entries with start and end times, breaks, job site, description, materials used and photos of the finished work
- Unsent reports survive a page reload, and photos that fail to upload can be retried
- Each report shows its status, and the reason when it's sent back
- Optional daily reminder
- Italian by default, English available

**For the owner**

- Dashboard and report review: approve a report, send it back with a reason, or correct it
- Job sites (*cantieri*): create and manage them, and choose which technicians work on each
- Warehouse (*magazzino*): items and stock levels, with stock movements written when a report is approved
- Workers (*operai*): create accounts, set a temporary password, deactivate or delete accounts, record employment level
- Monthly hours per worker
- Activity log of important actions

**Accounts and privacy**

- Email and password sign-in, optional Google sign-in, password recovery, and a forced password change after a temporary password
- Privacy, terms, cookie and data-request pages in Italian and English

## How it's built

| Part | Technology |
| --- | --- |
| App | [Expo](https://expo.dev) SDK 57, Expo Router, React Native, React Native Web, TypeScript |
| Backend | [Supabase](https://supabase.com): Postgres with Row Level Security, Auth, Storage, Realtime |
| Server code | Supabase Edge Functions (Deno) for actions that need administrator rights |
| Hosting | EAS Hosting for the website, EAS Update for installed apps |
| Tests | Node's built-in test runner |

## Security model

- **The database decides who can do what.** Row Level Security is on for every business table, and the SQL functions check the caller's role. The app can't give itself more rights.
- **No server keys in the app.** The app only holds Supabase's publishable key. Creating accounts, setting temporary passwords, deleting accounts and changing sign-in emails run in Edge Functions, the only place the service-role key exists.
- **Stock only changes on approval.** Technicians can't edit stock. Materials go on a report, and approving it writes the stock movements in a single database transaction.
- **Private photos.** Report photos sit in a private storage bucket and are shown through signed links that expire after five minutes.
- **Audit trail.** Important actions are written to the activity log.
- **Release checks.** Publishing stops if a server key ends up in a public setting, or if a required setting is missing.

More in [SECURITY.md](SECURITY.md).

## Project layout

```text
src/app/          screens (Expo Router); (admin) and (worker) hold each role's screens
src/components/   shared interface pieces
src/lib/          data access, photos, reminders, error messages
src/context/      sign-in and language state
src/i18n.ts       Italian and English text
supabase/         database SQL (run in number order) and Edge Functions
tests/            automated tests
scripts/          publishing and release checks
ops/              read-only checks for the live database
docs/             setup guides and dated project notes
release/          app store material and the backup guide
```

## Run it locally

You need Node.js 22.13 or newer.

```bash
npm ci
cp .env.example .env
```

**Try it without a backend.** In `.env`, set `EXPO_PUBLIC_DEMO_MODE=true`, then run `npm run web`. On the sign-in page, click **Privacy** under the sign-in box, then choose **Demo proprietario** (owner) or **Demo tecnico** (technician). If the storage notice covers them, click **Ho capito** first. Demo mode shows sample data and needs no database.

**With your own Supabase project.** Follow [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md) to create the database, then put your project URL and publishable key in `.env`. The Edge Functions are described in [supabase/functions/README.md](supabase/functions/README.md).

## Checks

```bash
npm run typecheck   # TypeScript
npm test            # automated tests
```

The tests read the SQL files, translations, error messages, release settings and publishing steps. For example, one test fails if a database error message has no Italian and English translation.

## Publishing

`npm run publish:web` runs the checks, builds the website with the settings stored in Expo (EAS), and deploys it. The settings it needs, including the company details shown on the legal pages, are listed in [.env.example](.env.example) and [docs/AUTOMATIC-UPDATES.md](docs/AUTOMATIC-UPDATES.md).

## License

No license is granted. The code is public so it can be read, but it may not be copied, changed or reused without permission.

© 2026 Orlando Perhati
