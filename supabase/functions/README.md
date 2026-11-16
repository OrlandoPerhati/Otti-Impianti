# Ottoimpianti Edge Functions

## create-worker
Creates an Auth account from a trusted server context. The caller must already be an active `admin` profile.

Deploy with the Supabase CLI:

```bash
supabase functions deploy create-worker
```

Supabase-hosted Edge Functions automatically expose `SUPABASE_URL` and a server secret in the function environment. If your project uses the new secret-key naming, configure `SUPABASE_SECRET_KEY`; the function also accepts the legacy `SUPABASE_SERVICE_ROLE_KEY` environment variable.

Never copy the server secret into the Expo app.
