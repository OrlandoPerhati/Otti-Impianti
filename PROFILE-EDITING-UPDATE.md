# Profile editing update — 17 November 2026

This is the complete Expo project for web, Android and iOS. It includes the previous theme, Google-only login, report and account features, plus the dependency versions that successfully built your Android APK.

## Where to edit details

- Your own account: Account → tap your name → Edit details.
- Any company account, including other administrators: Account → Company accounts → choose a person.
- A worker's existing profile also has an Edit details button.

Administrators can update names, phone numbers and login email addresses for other accounts. Worker employment levels can be edited too. Workers can update their own details. This editor does not change account roles, approval status or account IDs, so reports, hours and photos remain linked to the same people.

Your own email changes require email verification. Check both the old and new inboxes if Supabase requests two confirmations. The old email remains in use until verification completes. An administrator changing another person's login email must confirm the new address before saving; that change is immediate. Existing connected Google identities remain connected.

## Install the updated project on your PC

1. Stop the local Expo development server if it is running.
2. Copy the contents of this archive's `otti-impianti` folder into your existing project folder. Keep your existing `.env` and Expo account/project configuration.
3. Open a PowerShell terminal in that project folder and run:

```powershell
npm.cmd ci --include=dev
npm.cmd run typecheck
```

Only continue to a build if both commands succeed. If VS Code still shows old JSX errors after installation, run Developer: Reload Window from Ctrl+Shift+P.

## Web link for your uncle

Make sure your existing `.env` contains your Supabase public connection settings and `EXPO_PUBLIC_DEMO_MODE=false`.

```powershell
npx.cmd expo export --platform web
npx.cmd eas-cli@latest deploy
```

Send the new preview URL printed by Expo. The website is updated independently of the installed Android APK.

## Updated APK for your dad

```powershell
npx.cmd eas-cli@latest build --platform android --profile preview
```

When it succeeds, send the new APK/install link. Install it over the existing app using the same Expo project and Android signing key. Do not uninstall the old app first. Your existing APK already receives backend/data changes; the new editing screens require this rebuilt APK.

This update does not change the iPhone installation requirements. An iOS bundle export passed, but no new signed APK or IPA is included in this source archive.

## Supabase

The profile editing SQL functions and `update-account-email` Edge Function have already been installed in the connected Otti Impianti Supabase project (`bubnqsqxeckourwulocq`). The missing `delete-worker` Edge Function was also deployed earlier in this chat. No manual SQL is needed on that project for this update.

For a different Supabase project, apply the existing numbered SQL files through 019, then `supabase/migrations/20261117151447_account_profile_editing.sql`, and deploy the included functions.

### Email confirmation and Google return addresses

Open Authentication → URL Configuration → Redirect URLs in Supabase. Keep the existing addresses and add the exact addresses for the web deployment you will use:

```text
https://YOUR-WEB-DOMAIN/auth-callback
https://YOUR-WEB-DOMAIN/recover-password
https://YOUR-WEB-DOMAIN/account-email-callback
ottoimpianti://auth-callback
ottoimpianti://recover-password
ottoimpianti://account-email-callback
```

Replace `YOUR-WEB-DOMAIN` with the actual Expo preview or production hostname. If using localhost for development, add the equivalent callback paths for `http://localhost:8081`. Set the Site URL to your intended stable web address instead of a development-only address.

Email changes and password recovery also require working email delivery in Supabase. Custom SMTP is needed for reliable delivery to company users; the default test email service has recipient/rate limits. Email delivery was not tested against real inboxes during this update. See the existing account setup documents for SMTP configuration.

## Validation

- Clean `npm ci --include=dev` passed with the saved package lock.
- TypeScript check passed.
- 98 automated tests passed, including permissions for own/other/admin profiles, disabled accounts, audit history, email verification, duplicate callbacks and email conflicts.
- Web, Android and iOS bundle exports passed. These are bundle checks, not signed native builds or device installation tests.
- The deployed email endpoint passes browser preflight and rejects anonymous requests. Account listing is blocked for anonymous users.
- npm audit reported zero known dependency vulnerabilities at the time of this update; the report is included in `DEPENDENCY-AUDIT.json`.
- Browser visual testing was blocked by this environment's access to the local preview. Check the new editor and account list on the rebuilt APK and published website before production use.

The existing Supabase security advisories about authenticated security-definer functions and leaked-password protection are not a new full security certification. The new RPC functions check the authenticated user's live permissions and were tested for unauthorized access.
