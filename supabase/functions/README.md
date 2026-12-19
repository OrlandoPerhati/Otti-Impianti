# Ottoimpianti Edge Functions

## create-worker
Creates an Auth account from a trusted server context. The caller must already be an active `admin` profile.

Deploy with the Supabase CLI:

```bash
supabase functions deploy create-worker
```

Supabase-hosted Edge Functions automatically expose `SUPABASE_URL` and a server secret in the function environment. If your project uses the new secret-key naming, configure `SUPABASE_SECRET_KEY`; the function also accepts the legacy `SUPABASE_SERVICE_ROLE_KEY` environment variable.

Never copy the server secret into the Expo app.

## reset-worker-password
Lets an active `admin` give an active worker or supervisor a new temporary password
(8 to 72 characters), for example after they forgot theirs. The app then makes them
choose a new password at the next login. It refuses the caller's own account and
other admins, and records each use in the activity log without the password.

The **Nuova password temporanea** button on a worker's page calls it, so deploy the
function before publishing a website version that has the button:

```bash
supabase functions deploy reset-worker-password
```

Without the CLI, use the Supabase dashboard: **Edge Functions → Deploy a new
function → Via Editor**, name it exactly `reset-worker-password`, paste `index.ts`
and deploy. Keep **Verify JWT** on, as for `create-worker`.
