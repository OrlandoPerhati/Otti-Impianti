#!/usr/bin/env bash
# Run on the uncle-owned Linux backup runner, never in the mobile application.
set -euo pipefail
umask 077
for tool in pg_dump pg_restore rclone restic flock; do command -v "$tool" >/dev/null || { echo "Missing tool: $tool" >&2; exit 1; }; done
: "${PGSERVICE:?Configure a PostgreSQL service and password file on the runner}"
: "${RESTIC_REPOSITORY:?Configure the encrypted backup repository}"
: "${RESTIC_PASSWORD_FILE:?Configure a protected password file}"
: "${OTTI_STORAGE_REMOTE:?Configure a read-only rclone S3 remote}"
: "${OTTI_BACKUP_DIR:?Choose a dedicated absolute local directory}"
[[ "$OTTI_BACKUP_DIR" == /* && "$OTTI_BACKUP_DIR" != / ]] || exit 1
[[ "$OTTI_STORAGE_REMOTE" =~ ^[a-zA-Z0-9_-]+:$ ]] || { echo 'Use a configured remote name ending in :' >&2; exit 1; }
mkdir -p "$OTTI_BACKUP_DIR"
exec 9>"$OTTI_BACKUP_DIR/backup.lock"
flock -n 9 || { echo 'Another backup is running' >&2; exit 1; }
# Stable paths let restic deduplicate successive snapshots. No live data is deleted.
mkdir -p "$OTTI_BACKUP_DIR/snapshot/photos"
pg_dump --format=custom --no-owner --no-acl --file="$OTTI_BACKUP_DIR/database.pending.dump"
pg_restore --list "$OTTI_BACKUP_DIR/database.pending.dump" > /dev/null
mv "$OTTI_BACKUP_DIR/database.pending.dump" "$OTTI_BACKUP_DIR/snapshot/database.dump"
# Source is Supabase, destination is local. copy preserves locally cached deleted photos.
# Snapshot retention and eventual deletion must be set according to the approved policy.
rclone copy "${OTTI_STORAGE_REMOTE}report-photos" "$OTTI_BACKUP_DIR/snapshot/photos" --log-level ERROR
rclone lsjson "${OTTI_STORAGE_REMOTE}report-photos" --recursive --files-only > "$OTTI_BACKUP_DIR/snapshot/storage-manifest.json"
date -u +%FT%TZ > "$OTTI_BACKUP_DIR/snapshot/completed-at.txt"
restic backup "$OTTI_BACKUP_DIR/snapshot" --tag otti-production
# External monitoring must check this timestamp changes; absence of failures alone is insufficient.
date -u +%FT%TZ > "$OTTI_BACKUP_DIR/last-success.txt"
echo 'Encrypted backup completed. Restore verification is a separate scheduled task.'
