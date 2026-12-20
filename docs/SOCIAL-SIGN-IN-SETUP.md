# Google, Apple and email sign-in

Updated 16 November 2026. The app integration is included. Provider credentials,
consent configuration and real-device sign-in still need to be completed in
the company's accounts. This update did not change live Auth configuration.
The earlier read-only check found email sign-in enabled and Google/Apple disabled;
provider settings may have changed since then. The visible options are now email
and Google. Apple is deferred until before App Store publication; its buttons are
hidden on login and in account settings. No dependency versions changed in this
small UI update, so an existing installation does not need another npm ci.

## 1. Install the updated source

Stop Expo with **Ctrl+C**. Keep your existing `.env`, `app.json` and `eas.json`.
Replace the whole `src` directory and copy the included `assets`, `scripts`,
`tests`, `vendor`, `app.config.js`, `package.json` and `package-lock.json`.
Open the inner project folder containing `package.json`, then run:

```powershell
npm.cmd ci
npx.cmd expo start --web --localhost --clear
```

The package files include `expo-system-ui`, `expo-apple-authentication` and
`expo-web-browser`. Copying only `src` will leave required packages missing.

## 2. Allow the app to receive sign-in results

Open your [Supabase project](https://supabase.com/dashboard/project/bubnqsqxeckourwulocq),
then **Authentication → URL Configuration**. Keep **Site URL** set to your actual
published app address. Under **Redirect URLs**, add only the addresses you use:

| Where you run the app | App return URL |
| --- | --- |
| Local web, if Expo prints port 8081 | `http://localhost:8081/auth-callback` |
| Local web using 127.0.0.1 | `http://127.0.0.1:8081/auth-callback` |
| Published web app | Your exact HTTPS app origin followed by `/auth-callback` |
| Installed iOS/Android app | `ottoimpianti://auth-callback` |
| Expo Go development only | Its current exact `exp://.../--/auth-callback` address |

Use the actual port printed by Expo. A published web host must serve the Expo
single-page app for `/auth-callback` as well as `/login` and `/recover-password`.
Keep your existing password-recovery redirects. Do not use broad production
wildcards. Use a development build to verify mobile authentication before release;
Expo Go uses development identifiers and a changing return address.

There are two different callbacks: the provider returns to **Supabase**, then
Supabase returns to **your app**. Do not interchange them.

## 3. Enable Google

1. Open the company's [Google Cloud console](https://console.cloud.google.com/).
   Select the intended project and configure Google Auth Platform branding,
   audience and consent details for the company app.
2. Create an OAuth client of type **Web application**. This integration uses
   Supabase's browser flow on web and Android, so a native Google SDK client is
   not needed for this implementation.
3. Set this **Authorized redirect URI**:
   `https://bubnqsqxeckourwulocq.supabase.co/auth/v1/callback`
4. In Supabase, open **Authentication → Sign In / Providers → Google**
   (the navigation may be called **Providers**). Enable Google and enter that
   client's ID and secret. Save. Keep secrets in the provider configuration,
   never in `EXPO_PUBLIC_...` variables or the source ZIP.
5. If Google's consent configuration is in testing, add the intended testers.
   Complete any required consent publication before making it available to staff.

## 4. Enable Apple

Deferred for now. The steps below are retained for launch preparation. Once Apple
setup is complete, add "apple" to availableProviders in
src/components/SocialSignInButtons.tsx and update the sign-in-methods description.

Use the company's [Apple Developer account](https://developer.apple.com/account/):

1. Enable **Sign in with Apple** on the app's App ID. The included bundle ID
   is `it.ottoimpianti.app`; use your retained ID if your actual config differs.
2. Create a Services ID for browser sign-in, associated with that App ID.
   Configure its website domain as `bubnqsqxeckourwulocq.supabase.co`, and its
   return URL as `https://bubnqsqxeckourwulocq.supabase.co/auth/v1/callback`.
3. Create the Apple signing key and generate the client secret using Apple's
   Team ID and Key ID, following the official guide below. Store the `.p8`
   signing key privately. Register your email sender for Apple's private relay
   if you send account/recovery emails to relay addresses.
4. Enable **Apple** in Supabase's providers. Put the Services ID **first** in
   **Client IDs**, followed by the native App ID. Add the generated secret and save.
5. Renew the OAuth client secret before its expiry, at most six months. The
   reusable `.p8` signing key and the expiring client secret are different items.

The app uses Apple's system sign-in sheet on supported iPhones/iPads. Web and
Android use Apple's browser flow. `app.config.js` already adds the Apple
capability and required plugins; rebuild native development/production apps after
installing this update. A Metro refresh does not add native modules to an old binary.

## 5. Connect providers to existing worker/admin accounts

In Supabase's authentication/provider settings, enable **Allow manual linking**
(also called **Enable Manual Linking**) for the account-linking feature.

Staff can then:

1. Sign in with their existing company email and password.
2. Open **Account → Sign-in & security → Sign-in methods**.
3. Choose **Connect Google**, and approve in Google's interface. Connect Apple
   becomes available after its launch setup and UI are restored.
4. Check the **Connected** label, then sign out and test that provider at login.

Supabase can automatically associate a verified matching email with an existing
account. Connecting from inside the account is the clearest path when the
provider email differs, particularly Apple's **Hide My Email**. Company roles
and names continue to come from company-managed profiles.

The live project was checked read-only: new Auth users receive inactive worker
profiles, and company access requires an active, non-deleted profile with the
first-login password requirement completed. This integration does not activate
new profiles, grant admin roles or add a public company-account signup form.
An unfamiliar social identity may create a pending Auth record; it cannot access
company work data. Use the existing account/linking flow instead of creating a
second account for the same employee.

No new SQL migration is needed. Keep the existing 018/019 protections and
server-authorized account management in place.

## 6. Verify before sharing with staff

Use disposable approved test accounts in your configured environment:

- Email/password login, Enter-to-submit and password visibility.
- Google login, followed by the correct admin/worker destination.
- Linking Google with a different email. Verify Apple and its private-email flow
  when that provider is restored before launch.
- Cancellation, an expired return link, unavailable network and disabled provider.
- A new/unapproved provider account must not gain company access.
- First-login password changes, password recovery and sign-out across devices.
- Native iPhone and Android builds, including return from the provider's interface.

In demo mode, provider buttons show preview feedback and do not contact real
Google/Apple accounts. In the real app, a disabled provider produces an in-app
message before opening a browser. Email/password remains available.

## Official setup references

- [Google with Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
- [Apple with Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-apple)
- [Identity linking](https://supabase.com/docs/guides/auth/auth-identity-linking)
- [Expo Apple authentication](https://docs.expo.dev/versions/v57.0.0/sdk/apple-authentication/)
- [Expo WebBrowser](https://docs.expo.dev/versions/v57.0.0/sdk/webbrowser/)
