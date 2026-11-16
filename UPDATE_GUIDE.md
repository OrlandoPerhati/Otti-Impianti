# Otti Impianti — Workday update

This package updates your existing project. The live website and Supabase project have not been changed.

## Install in this order

1. Make a copy of your current project folder. Extract this ZIP, then copy everything inside `otti-impianti-update` into your existing project folder. Merge the folders and replace matching files. Keep your existing connection configuration.
2. Open a terminal in that project folder and run `npm install`.
3. In your existing Supabase project's SQL Editor, open `supabase/017_work_entries.sql`, paste its entire contents into a new query, and run it. This requires the existing migrations 001–016. Do not recreate the database or run demo data. The new SQL preserves existing reports, photos and stock movements.
4. In Supabase → Edge Functions → `create-worker` → Code, replace `index.ts` with the contents of `supabase/functions/create-worker/index.ts`, then deploy it. Keep the existing secrets/authentication setup. No new API key is needed.
5. Restart Expo with `npx expo start -c`. Test using a worker and an admin account.
6. Rebuild and publish the web app using your existing Expo deployment process. If you use the EAS Hosting CLI: run `npx expo export --platform web`, then `npx eas-cli deploy --prod`. Check the target project before confirming the deployment. Send your uncle the production URL printed by the deploy command. The old `--wrtj54cga7` URL identifies an immutable preview deployment and will keep serving its old files; reloading that old link does not upgrade it.

Apply the SQL and publish the new app together while nobody is submitting reports: the old report-submission API is intentionally disabled by migration 017. Keep your project/database backup; rolling back only the app would not restore compatibility.

For an installed iOS/Android app, rebuild it because this update adds `expo-notifications`. A web deployment does not update an installed native binary.

## What changed

- Profile is a button at the top right. It is removed from bottom tabs and the desktop sidebar. The app logo opens Home. Both account types use this navigation.
- A worker can have several active site assignments and create several entries per day, including repeat visits to the same site.
- Work categories: Cantiere, Intervento, Permesso, Ferie and Malattia. An Intervento has a customer/address/title and does not require a site assignment.
- Each entry has its own date, hours, break, description, material notes and photos. The day shows worked hours separately from leave hours. Overlapping entries are rejected by the database, including simultaneous save requests. Same-day time ranges only; split overnight work across dates.
- Dates are entered as DD.MM.YYYY and stored in ISO format. Business-day calculations use Europe/Rome.
- Workers write materials and quantities manually and/or attach photos of receipts, delivery notes or materials. There is no automatic photo reading in this version.
- Save a draft before leaving. Report text is also cached on the current device; unsaved photo selections remain in the current session. Saving uploads them to Supabase. A failed photo upload retains the failed photos for retry and does not submit the report prematurely.
- Saving/submitting displays visible feedback. Successful submission also opens a confirmation popup.
- Admins enter a reason when returning a report. Workers see it in the report detail and can edit/resubmit older returned reports.
- Admins can edit reports themselves and save/approve. Old/new report contents are recorded in the activity log. Conflicting edits require a reload.
- Approving work and reconciling materials are separate. The Reports screen lists approved entries whose materials still need review.
- Admin material review supports warehouse use, purchases for warehouse, warehouse returns, and purchases directly for a job. A direct job purchase does not consume warehouse stock. Confirming an empty list marks a no-material report reviewed.
- Re-reviewing applies only the difference from previous stock movements. Deleting a report reverses its net movements once. A reversal that would make stock negative is rejected.
- Employment levels: Apprendista, Operaio 1/2/3 and Caposquadra. Choose them when creating a worker, or edit them from the worker's profile. These levels do not grant management access. Existing Supervisor accounts keep their existing management access.
- Worker creation validates the initial site and rolls back a new account if assignment fails. If cleanup itself fails, it attempts to disable the incomplete profile and reports its ID for administrator cleanup.
- Short fade animations respect reduced-motion preferences. Buttons retain press feedback, and controls/cards adapt to mobile and desktop widths.

## 16:45 reminder

Every worker sees an in-app reminder after 16:45 Italian time if today's entries are missing, drafts or returned reports. An open app checks every minute.

Profile → Report reminder lets the worker enable notifications:

- iOS installed build: a daily local notification at 16:45 Europe/Rome, even when closed.
- Android installed build: a daily local notification at 16:45 in the phone's timezone, even when closed. Phone notification settings can delay delivery.
- Web: a browser notification when the app is open, permission is granted, and a report is due. No background web push is included. Unsupported mobile browsers still display the in-app reminder.

Native daily notifications are generic reminders; they do not check the database while the app is closed, so they can still appear after reports were submitted. Logging out cancels the scheduled reminder. Enabling notifications requires the worker's permission.

## Quick real-account check before your uncle uses it

1. Create a worker with an initial site. Verify the success popup and login.
2. Assign the worker to a second site. The first assignment must remain active.
3. Worker: save 08:00–10:00 at site A, 10:00–12:00 at site B and 13:00–15:00 as an Intervento. Check daily totals and try an overlapping time.
4. Attach a receipt and material notes; submit. Verify the admin sees both.
5. Admin: return one report with a reason. Worker: correct it from its detail screen and resubmit.
6. Admin: edit a report directly and approve. Stock must not change yet.
7. Review material usage, confirm stock changes, then repeat/correct the review. Stock must not be deducted twice.
8. Check Profile at top right, logo → Home, photo zoom/drag on PC, and reminder permissions on the actual phones.

## Verification performed

- TypeScript compilation.
- Web production export and iOS/Android JavaScript/Hermes bundle exports. This is not an App Store/Play Store build or a physical-device notification test.
- Local PostgreSQL-compatible PGlite tests apply migrations 001–017 with mocked Supabase auth/storage infrastructure, rerun 017, and exercise report permissions, multiple assignments, overlaps, report returns, editing conflicts, inventory reconciliation/reversal and photo registration restrictions.
- Existing photo upload/retry tests.
- Local browser checks of worker navigation and responsive layouts. Production database, real sessions, live photo storage and real phones still require the checks above.

Run `npm run typecheck` and `npm test` to repeat automated checks. Tests use only an isolated local database and do not contact your Supabase project.

Deployment URL reference: https://docs.expo.dev/eas/hosting/deployments-and-aliases/
