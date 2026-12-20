# Otti Impianti — automatic delivery of updates

This source update keeps the current design, authentication, roles, Supabase
project and business workflows. It adds Expo Update, a permanent production web
release command and safe detection of new web versions. Nothing has been
published from this workspace: the Expo CLI here is not signed in.

## What users receive

| Change | Delivery |
| --- | --- |
| Reports, job assignments, jobsites and stock | Existing Supabase live subscriptions; missed changes refresh after reconnect/foreground |
| Published website UI, text, assets and JavaScript | Same production URL; a running tab checks once a minute while visible/online, then refreshes after 60 seconds idle on a safe page |
| Published compatible native UI, text, assets and JavaScript | Downloads on launch or after returning to the app (foreground checks limited to once every five minutes); applies on the next cold launch, or with Update now on a safe page |
| Native dependencies, native configuration, permissions or Expo SDK | New signed binary/install required; fingerprint matching prevents incompatible updates reaching an older binary |

Unfinished reports/photos remain protected even when their tab stays mounted in
the background. Active dialogs and account edits also block in-session restarts.
Login, recovery, settings, detail and editing routes never auto-refresh. Native
apps never restart themselves during an active session. A new version can still
be obtained by closing/reopening normally. Without Remember me, restarting a
native app may require signing in again.

No connection means no new download. An installed native app can launch its
embedded/cached version; **this does not add full offline data saving, an upload
queue, offline photos, conflict resolution or background synchronization**.
Those remain separate work. Data refresh does not silently submit a draft.

## One-time activation in your existing project

1. Stop Expo. Copy the archive's `otti-impianti` contents over your existing inner
   project folder containing `package.json`. Keep `.env`, `.git`, credentials and
   your existing Expo project/signing setup. Do not create another nested folder.
2. Open that folder in VS Code and run in PowerShell:

   ```powershell
   npm.cmd ci --include=dev
   npm.cmd run typecheck
   npx.cmd eas-cli@27.10.0 whoami
   ```

   If Expo says Not logged in, run `npx.cmd eas-cli@27.10.0 login`.
3. In [your Expo project's environment variables](https://expo.dev/accounts/orlandop/projects/ottoimpianti/environment-variables),
   select **preview**, which is the existing APK environment. Keep these values
   set on EAS with Plain text or Sensitive visibility (public client values must
   be readable by the update/export process):

   - `EXPO_PUBLIC_SUPABASE_URL`: `https://bubnqsqxeckourwulocq.supabase.co`
   - `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: your existing public publishable/anon key
   - `EXPO_PUBLIC_DEMO_MODE`: `false`
   - `EXPO_PUBLIC_APP_URL`: your permanent **production** HTTPS origin, without a
     page path. Use the production URL shown in Expo Hosting, not an individual
     preview/deployment URL. Keep the existing production subdomain. If this
     address ever changes, also update `og:url` and `og:image` in
     `public/index.html`, which set the link preview shown in WhatsApp and email.
   - `EXPO_PUBLIC_LEGAL_COMPANY`, `EXPO_PUBLIC_LEGAL_ADDRESS`, `EXPO_PUBLIC_PRIVACY_EMAIL`
     and `EXPO_PUBLIC_LEGAL_VAT`: the company name, registered address, privacy
     contact and 11-digit VAT number shown on the privacy, terms and support pages.
     They are kept here rather than in the public repository. Publishing stops if
     one is missing.

   Existing explicit privacy/support/account-request URLs are still supported;
   otherwise the app uses its built-in pages on `EXPO_PUBLIC_APP_URL`.
   Keep all other existing OAuth/environment settings. Never add a service-role
   key, secret key, database password or Expo token to an `EXPO_PUBLIC_` variable.
4. Build the new APK once:

   ```powershell
   npx.cmd eas-cli@27.10.0 build --platform android --profile preview
   ```

   This profile now uses the **stable** update channel. Expo Build creates its
   channel/branch if needed. Install the resulting APK over the previous one on
   each Android phone, using the same signing key. Older APKs without Expo Update
   cannot acquire this capability remotely. Future iOS builds use the same update
   setup; an APK still cannot be installed on an iPhone.
5. Publish the website and app update:

   ```powershell
   npm.cmd run publish:all
   ```

   This validates TypeScript/tests, loads EAS preview variables, validates the
   existing backend and public credentials, exports all requested platforms,
   writes the web version manifest, publishes to **stable**, and deploys web with
   **--prod**. It never intentionally creates a fresh production address. Share
   the production URL printed by Expo; visitors continue using that same URL.
   If only publishing web before the APK finishes, use `npm.cmd run publish:web`.

No new SQL, database table or Supabase setting is needed for this update setup.
The connected project's existing realtime publication was checked read-only.

## Future releases

Saving a file locally does not publish it to users. Test every release on your
own phone before it reaches the workers:

1. **One time only:** build a test app for your own phone and install it there.

   ```powershell
   npx.cmd eas-cli@27.10.0 build --platform android --profile staging
   ```

   It is the same app, but it follows the **staging** update channel instead of
   **stable**. Workers keep the normal preview or store builds.
2. Commit your change, then publish it as a test release:

   ```powershell
   npm.cmd run publish:staging
   ```

   Only staging builds receive it. The website goes to a separate preview
   address that Expo prints; the production website does not change.
3. On your phone, open the app, wait a moment, then close and reopen it (or tap
   Update now). Check the change there and at the preview address.
4. Release the same code to everyone, without changing anything in between:

   ```powershell
   npm.cmd run publish:all
   ```

No new installation link is needed for compatible releases, and users do not
have to download the source ZIP.

Useful alternatives:

```powershell
npm.cmd run publish:web
npm.cmd run publish:app
npm.cmd run publish:all -- --dry-run
npm.cmd run publish:staging -- --dry-run
```

Preview APKs and store builds both use **stable**, so every worker gets the same
released app; only the **staging** profile uses **staging**. The profiles retain
their respective EAS environments. Before a store release, put the same real
backend, OAuth and public URL settings into EAS **production**, then use
`npm.cmd run publish:all -- --environment production`. Do not repoint an
environment to a test database or publish untested changes to stable.

Changes to `app.json`, `app.config.js` or `eas.json` change the native app, so
they need a new build: an update published afterwards does not reach a phone
that still has an older build installed.

There is no cross-service transaction between native update publishing and web
hosting. If the app upload succeeds but the web deploy fails, the script says so;
fix the hosting failure and run `npm.cmd run publish:web`. An export/test/config
failure prevents later publishing steps. Use Expo's previous deployment/rollback
tools if a published release needs reverting.

## Verification and remaining checks

See `UPDATE-VALIDATION.md` for the checks performed on this package. Actual signed
build delivery, account permissions/quota, production hosting and a second release
received on a real phone must be verified after activation in your Expo account.

Full offline synchronization and the complete reminder workflow are not claimed
as completed by this update-delivery work.

Official references: [Expo Update setup](https://docs.expo.dev/eas-update/getting-started/),
[runtime matching](https://docs.expo.dev/eas-update/runtime-versions/),
[production web aliases](https://docs.expo.dev/eas/hosting/deployments-and-aliases/).
