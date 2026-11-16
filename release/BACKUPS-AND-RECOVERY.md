# Backup and recovery activation — not yet active

Budget target: approximately EUR 50/month operating allowance, plus store fees/tax. Do not purchase extra plans automatically. Supabase Pro, an independent encrypted storage repository, a small scheduled runner and monitoring must be under uncle's ownership. No live connection was made during preparation.

## Proposed deployment
1. Upgrade the existing Supabase organization/project to Pro; confirm the actual checkout total and region. Keep billing alerts and a backup payment method appropriate to the owner. Supabase daily backups do not include Storage file contents.
2. Create a separate backup account/repository (for example B2 in an appropriate region) with version retention and restricted credentials. A repository with the same owner credentials as production is not fully independent. Evaluate immutable retention/append-only access and compatibility with restic locks before activating; not configured by this package.
3. Provision a small Linux runner with enough encrypted local disk for all photos plus a database dump. Install matching-major-or-newer PostgreSQL client, rclone, restic and flock. Scripts require no inbound public service.
4. Configure PGSERVICE through a protected service file and PGPASSFILE, using the appropriate Supabase direct/session connection and SSL. Use a dedicated role with sufficient read access for a complete dump. Validate it includes required application, auth and storage metadata. Do not use the transaction pooler blindly.
5. Configure rclone remote `otti-source:` for the project's Supabase S3 endpoint using the Dashboard's endpoint/region/credentials. Restrict to read/list if supported; otherwise protect privileged credentials on the runner. Confirm `report-photos` is the only bucket in use; extend the script for any additional bucket.
6. Initialize restic on the independent repository manually. Store the encryption password in the owner's password manager and offline recovery record. A lost encryption password makes backups unusable.
7. Install ops/backup.sh as /opt/otti-backup/backup.sh, executable and owned by root. Use an unprivileged otti-backup service user. Create /var/lib/otti-backup with ownership for that user. Set rclone config, PostgreSQL config, RESTIC_CACHE_DIR and password paths explicitly in the environment; ProtectHome prevents use of home-directory configs.
8. Create root-owned /etc/otti-backup/runner.env (mode 0600). Set PGSERVICE, PGSERVICEFILE, PGPASSFILE, RCLONE_CONFIG, RESTIC_REPOSITORY, RESTIC_PASSWORD_FILE, RESTIC_CACHE_DIR=/var/lib/otti-backup/cache, OTTI_BACKUP_DIR=/var/lib/otti-backup/data, OTTI_STORAGE_REMOTE=otti-source: and repository-specific credentials. No secrets belong in the ZIP, mobile app or EXPO_PUBLIC variables.
9. Run the service once and verify the encrypted snapshot and photos. Then install/enable the included systemd timer. It proposes hourly backups, not a guaranteed one-hour loss limit.
10. Monitor both uptime and backup freshness externally. Alert the named responder if the last successful backup is older than two hours, service fails, disk fills, or repository uploads fail. The script writes last-success.txt only after a successful restic upload; it does not configure a remote monitor itself. Monitor a backend health check as well as the public website, without exposing user data. Test delivery of alerts.

## Retention and storage costs
The supplied script deliberately never prunes remote snapshots or deletes live data. It caches deleted photos locally and records a current remote file manifest, so old objects remain recoverable. This also means privacy deletion and retention need an explicit process. Choose retention with the owner; proposed starting discussion: 30 daily snapshots and 12 weekly snapshots. Hourly snapshots must be aged down to that schedule through a tested maintenance job. Configure retention before regular use, not indefinite storage. Do not add an automatic destructive prune without verifying restores and provider immutability behavior.

Database and photo copies are not one atomic snapshot. Uploads/deletions during backup can cause mismatches. Validate report-to-object references in each recovery drill and, if necessary, use an adjacent photo snapshot. A file deleted before it was ever copied is not recoverable. Pro daily backups alone may lose a day of database changes; scheduled independent backups reduce the window only when successful.

## First restore drill — required before saying backups work
Restore a restic snapshot into an isolated directory, never over live files. Validate pg_restore --list, then rehearse migration into a separate compatible Supabase test project. Supabase-managed roles/schemas must be handled deliberately; do not blindly pg_restore over production. Account passwords, auth settings, extensions, RLS, role grants, secrets, Edge Functions, storage bucket settings and URLs need explicit verification. Preserve source code/migrations/config separately in uncle's repository.

Restore report photos via the Storage API/S3 with the original object keys; restoring database metadata alone does not restore bytes. Check a report, its photos, login, permissions, inventory quantities and absence entries. Record actual recovery time and the newest verified timestamps. A successful dump/list command is NOT a complete restore test.

After the drill, run periodic restic integrity checks and repeat restore tests monthly and after schema changes. Assign a second responder if you are unavailable. Backups do not keep the app available during a provider outage; maintain a simple paper/spreadsheet work-report fallback.

## Release limitations
Full durable offline drafts/photo queues are not delivered in this patch. Test interruption behavior explicitly; do not promise unsent work survives uninstall, app-data clearing or every crash. No automatic failover, 24/7 response contract or zero-loss guarantee is included in the EUR 50 budget.

Sources:
https://supabase.com/docs/guides/platform/backups
https://supabase.com/docs/guides/storage/s3/authentication
https://supabase.com/docs/guides/storage/s3/compatibility
