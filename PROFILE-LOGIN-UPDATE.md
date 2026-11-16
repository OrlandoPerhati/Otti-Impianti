# Profile and sign-in update

16 November 2026. Supersedes the slate-glass package and includes its complete
source, palette, mobile, account, report, privacy and navigation fixes.

The profile overview shows an avatar, name, email, role and three menu rows:
Sign-in & security, Preferences, Privacy & support. Personal details open by
tapping the profile card. Password forms, sign-in methods, device actions,
language/reminder settings and legal documents appear only after opening them.
Leaving the account tab closes its detailed view, unmounting password inputs.
Desktop account access and the rightmost mobile account tab are retained.

Login follows the supplied screenshot with no top illustration: a centered
glass form, inline email/password icons, Remember me, password visibility,
recovery, a login button and a single centered Google button. The existing
slate palette is retained. Help/legal links expand on demand. Apple buttons are
hidden from login and account settings until Apple Developer setup is completed
before publication. Its integration is retained for that later step. Google uses
the system browser and returns to the app using PKCE. Existing accounts can
connect Google, including an identity whose email differs from the company email.
OAuth-only accounts use verified email recovery to set up a password rather
than being asked for a current password they do not have.

Security checks cover callback origin/scheme/path, a recent saved app intent,
single-use code exchange, explicit SDK PKCE flow correlation, duplicate native
callbacks, server-verified account identity and expected-user checks when linking.
Apple uses a fresh nonce, SHA-256 challenge and state check. Tokens in incoming
URLs are rejected. Account roles and activation remain database-controlled.
Provider passwords and client secrets are never collected by this UI.

The existing database's inactive-by-default signup trigger and access-role
function were inspected read-only. No company accounts, live Auth settings,
sessions or database schema were changed. Provider activation requires the
company's external credentials; see SOCIAL-SIGN-IN-SETUP.md.

Remember me preserves existing persistent sessions by default. Unchecking it
uses the current browser tab's sessionStorage, or process memory on native apps.
Native remembered sessions continue to use the existing chunked SecureStore
adapter. Sign-out removes both stores. Six storage tests cover session lifetime,
migration between choices, failed writes and serialized removal.

Validation: 87 automated tests, TypeScript, dependency audit and bundle exports
for web/iOS/Android. Responsive browser checks cover phone/tablet widths from
320 through 844 pixels, plus desktop. Layout checks use demo accounts.
The final login is centered on both axes at the tested portrait sizes, keeps
Google centered, and scrolls from the top on short landscape screens.
See ops/centered-login-layout-checks.json for the seven final measurements.

Actual Google/Apple consent and token exchanges, native system authentication,
email delivery and signed phone installations have not been tested with real
credentials. Bundle export verifies code packaging, not native signing or
store approval. Previous legal documents remain company-review drafts.
