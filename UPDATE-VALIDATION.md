# Automatic update delivery — validation

Checked on 17 November 2026. These are source/package checks, not a claim that a
signed app, live deployment or full offline system has been delivered.

| Check | Result |
| --- | --- |
| Clean `npm ci --include=dev` dependency installation | Passed; 649 packages installed, no peer-dependency bypass |
| `npm run typecheck` | Passed |
| `npm test` | 143 passed, zero failures/skips |
| Expo production-format web export | Passed |
| Expo iOS + Android exports (Hermes bundles and asset map) | Passed |
| Native SDK version matching | Expo Update 57.0.28 matches Expo SDK 57's bundled recommendation |
| Existing animation pins | Reanimated 4.5.1 and Worklets 0.10.1 preserved |
| `package.json` / lockfile | Dependency inputs match; clean install verified |
| Native runtime fingerprint across web release-ID changes | Identical; changing the web release identifier does not invalidate installed native runtimes |
| Browser smoke check | Existing Midnight Glass login renders with no application error observed; no real credentials submitted |
| Existing Supabase publication | Checked read-only: daily_reports, inventory_items, job_assignments, job_sites, stock_movements |
| Supabase source files, AuthContext and worker-level translations | Byte-for-byte preserved from the previous source package |
| Publishing dry-run | Correct exports, stable channel, explicit EAS environment and production web deploy; no uploads |

Behavioral tests cover web idle refresh, protected editor/auth/new routes,
independent blockers for multiple mounted forms, offline/hidden/focused-input
states, malformed manifests, unchanged releases, native foreground throttling,
duplicate restart taps, Expo Go/development guards, release configuration and
ordering, realtime reconnect/foreground recovery, batching and cleanup.

The exports used explicit local demo settings for build/UI verification and were
not published. They are excluded from this source ZIP. The publishing helper
rejects demo mode, server credentials and a different Supabase backend.

## Dependency audit finding

The current npm audit reports **24 high-severity dependency entries**, all
attributed to the upstream Picomatch ReDoS advisory
[GHSA-fc5q-39xc-vjpf](https://github.com/advisories/GHSA-fc5q-39xc-vjpf), including
transitive Expo/Metro/React Native dependency chains. The advisory lists no
published patched version at the time of this check. The complete current
report is `DEPENDENCY-AUDIT.json` and supersedes older zero-finding reports in
previous package notes.

No `npm audit fix --force`, SDK downgrade, peer-dependency bypass or unreviewed
vendored patch was used. Recheck the advisory for an official compatible fix
before a public release. This finding is documented, not claimed as fixed.

## Activation checks that need the Expo account and real devices

The Expo CLI in this workspace returns **Not logged in**. No Expo publication,
signed build or live website change was made here. Follow `AUTOMATIC-UPDATES.md`
in the already signed-in local project.

After the one-time replacement APK is installed, verify:

1. Publish a harmless text change with `npm.cmd run publish:all`.
2. On a phone, launch online, allow the update to download, then cold-launch
   again (or choose Update now from a safe home/list page). Confirm the new text.
3. Keep another browser tab open at the permanent production URL; confirm it
   detects the new release and applies during an idle pause.
4. Repeat with an unfinished report/photo, an open dialog and an account edit;
   confirm no automatic restart discards that work.
5. Disconnect/reconnect while viewing reports/jobsites/stock and verify current
   authorized data returns. This tests refresh recovery, not offline submission.

Actual iOS native Liquid Glass, native installation/update delivery, Google
callbacks on the final production URLs, EAS account/quota and production hosting
still require those account/device checks. Full offline saving/sync and complete
reminders remain separate work.
