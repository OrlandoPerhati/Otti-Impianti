# Phase 2 — Connect the real Supabase backend

Do this after copying the Phase 2 update into the project.

## 1. Create the project

Go to Supabase and create a new project named `ottoimpianti`.
Use a strong database password and keep it in a password manager.
For a company operating in Italy, choose an EU region that makes sense for the business.

## 2. Run the database SQL

In the Supabase Dashboard open **SQL Editor**.

For a **new, empty** project, run these files in order (this is the same order
the automated tests use):

1. `supabase/001_schema.sql`
2. `supabase/003_live_api.sql` through `supabase/019_launch_access_controls.sql`, in number order
3. `supabase/migrations/20261117151447_account_profile_editing.sql`

Do not run `002_demo_business_data.sql` on the real company database unless you intentionally want fake sample records.

Do not re-run these files on a project that already has data. Later files
replace functions from earlier ones (for example `complete_password_change` is
tightened in 019), so re-running an older file would bring back the older,
weaker version. To check an existing project, run the read-only
`ops/live-state-check.sql` instead: it compares the project with these files
and returns one short table (OK / CHECK / PROBLEM per area).

## 3. Create the owner account

For the first setup, create the owner's user from the Supabase Authentication dashboard.
Then run this in SQL Editor, replacing the email:

```sql
update public.profiles
set role = 'admin', full_name = 'OWNER NAME'
where id = (
  select id from auth.users where email = 'OWNER_EMAIL'
);
```

The app never lets a user choose their own role.

## 4. Get the two public app values

Open the project's **Connect** panel and copy:

- Project URL
- Publishable key

These values are intended for the client app when RLS is configured correctly.
Never put the `service_role` secret in the mobile app.

## 5. Create `.env`

In the project root, create a file literally named `.env` next to `package.json`.

Put:

```env
EXPO_PUBLIC_SUPABASE_URL=PASTE_PROJECT_URL_HERE
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=PASTE_PUBLISHABLE_KEY_HERE
EXPO_PUBLIC_DEMO_MODE=false
```

`.env` is already ignored by git.

## 6. Restart Expo

Stop Expo with `Ctrl+C`, then:

```powershell
npx.cmd expo start -c
```

The demo buttons should disappear.

## 7. First real workflow

Before a worker can submit a report, the database needs:

- the worker's Auth account
- their `profiles` row (created automatically)
- at least one `job_sites` row
- an active `job_assignments` row linking the worker to the job site
- inventory items + opening stock movements if material tracking is used

For Phase 2 we can create those test records from the Supabase Dashboard. The next app phase will add owner screens to create/invite workers, create job sites, and receive stock directly from the app.

## Security note

Keep RLS enabled. Do not add broad policies such as `using (true)` just to make an error disappear. If a real-data query is blocked, fix the exact policy or workflow instead.
