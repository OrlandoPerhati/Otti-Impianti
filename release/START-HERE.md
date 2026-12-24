# Otti Impianti — preparation for store release

Status: preparation package, not a published/signed app. No paid accounts, account transfers, live backups or store uploads have been performed.

## Install this patch
Copy the contents into the existing project, merging folders. Do not delete the existing src folder. Keep your current app.json: app.config.js extends it and preserves the existing Expo project ID and app identifiers. If you already added app.config.js or eas.json yourself, merge instead of overwriting.

Run `npm.cmd run typecheck` and `npm.cmd test`. There are no new npm dependencies and no SQL migration in this patch.

## 1. Ownership before signing
Your uncle must own the Apple/Google accounts, Expo organization, Supabase organization, repository, billing and recovery methods. Invite your own account with the access needed for development. Do not share passwords or recovery codes here.

Confirm the legal entity type and registered name first. Apple enrollment depends on that. Transfer the EXISTING Expo/Supabase projects through provider settings with the required accounts; do not create a new empty database. Verify access and the existing website afterwards.

The app currently uses `it.ottoimpianti.app` for Android and iOS. Confirm availability and uncle approval before the FIRST signed store build. Do not rename after registration casually. The existing project ID is preserved. The new version is 1.0.0; EAS manages incrementing build numbers remotely.

## 2. Supply public release settings
In the uncle-owned Expo project, configure production environment variables:
- EXPO_PUBLIC_SUPABASE_URL: existing live backend HTTPS URL
- EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: public publishable/anon key only
- EXPO_PUBLIC_PRIVACY_URL: final published privacy page
- EXPO_PUBLIC_SUPPORT_URL: final published support/account recovery page
- EXPO_PUBLIC_ACCOUNT_REQUEST_URL: working page to initiate account deletion (not just a policy or generic email)

The build profile sets EXPO_PUBLIC_DEMO_MODE=false. Never put Supabase service-role keys, database passwords, S3 backup keys or store service-account keys in EXPO_PUBLIC variables. Those values are shipped to users.

Create equivalent preview environment settings for internal testing. Prefer a separate test backend with synthetic data; if using production, understand tests write live data. Do not use real employee data for screenshots/review accounts.

Production builds fail if required settings are missing, use demo mode or include an identifiable privileged backend key. The check validates configuration syntax, NOT whether public pages work or their policies are accurate.

For local checks, use the public values from your local environment through Expo. `node scripts/release-check.cjs` reads the shell environment, not .env automatically.

## 3. First Android install
After confirming project ownership, run from Windows:

    npx.cmd eas-cli whoami
    npx.cmd eas-cli project:info
    npx.cmd eas-cli build --platform android --profile preview

This creates an APK for physical-device testing. Use the download link from EAS. Do not run the old web deploy command for this step.

Verify camera/gallery permission denial and acceptance, login after restarting, create worker, reports/photos, two work entries, rejection/resubmission, inventory review, offline errors, reminders, profile/home navigation, support links and logout. Losing unsaved photos/offline changes remains a release test gate; this patch does not implement a full offline sync engine.

## 4. Store builds and uploads
Once enrollment and required public pages are ready:

    npx.cmd eas-cli build --platform android --profile production
    npx.cmd eas-cli build --platform ios --profile production

EAS will guide authorized signing setup. Builds need your uncle's verified accounts. iOS production builds can be tested through TestFlight. Native compilation/signing and physical-device testing are still pending; JS bundle exports do not replace these checks.

Google: create the app in uncle's Play Console and manually upload the first Android AAB, then configure API submission credentials if desired. New personal developer accounts have the applicable 12-tester/14-day closed-test gate and must apply for production access.

Apple: create the App Store Connect app record using the same bundle ID. Upload the selected build with `npx.cmd eas-cli submit --platform ios`, choose the correct build and follow the prompts. Upload does not publish it: test through TestFlight, complete metadata and send for App Review. Consider unlisted distribution for employee-owned phones after review; it is not automatic or an access-control replacement.

Do not submit blindly using --latest if several builds exist. Check version, account, project and environment.

## 5. Before review
Complete STORE-MATERIALS.md with uncle's details and have uncle confirm the app's privacy page. Publish real privacy/support/deletion pages, test from a signed-out browser, and set the EAS URLs. Confirm the deletion process actually removes non-retained account data and explains any lawful retention; a disabled account alone is not deletion. Apple generally does not accept forcing a support email/phone call as the only deletion path. An actual request form and documented manual processing can be appropriate. This package adds links, not the destination workflow.

Create isolated reviewer accounts with synthetic worker/site/material data and working permissions. Finish first-login password change before giving credentials to reviewers. Supply credentials only in the stores' review forms. Capture screenshots from the actual final signed app on the device sizes requested by each console, including iPad because supportsTablet is currently true. Do not submit desktop screenshots as iPhone screenshots.

## 6. Data protection before rollout
Follow BACKUPS-AND-RECOVERY.md. Backups and monitoring are not active until configured and tested. After activation, perform one recovery drill and document the latest recoverable database and photo timestamps. Agree with your uncle how much missing work and downtime he can accept.

## Inputs still needed
- Ditta individuale or incorporated company; exact registered name and business address.
- Business support/privacy email, public website/domain if any.
- Whether uncle already has Apple/Google developer accounts and an Expo organization.
- Who responds to backup/outage alerts, and who acts when you are unavailable.
- Owner-approved retention policy, especially absence/sickness records and old photos.

Sources checked 28 September 2026:
https://docs.expo.dev/build/eas-json/
https://docs.expo.dev/submit/android/
https://developer.apple.com/support/unlisted-app-distribution/
https://developer.apple.com/support/offering-account-deletion-in-your-app/
https://support.google.com/googleplay/android-developer/answer/13327111
https://support.google.com/googleplay/android-developer/answer/14151465
