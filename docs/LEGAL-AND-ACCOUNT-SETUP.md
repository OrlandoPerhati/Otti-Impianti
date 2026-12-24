# Legal and account setup — 16 November 2026

## Included pages

The app includes bilingual privacy, terms of use, cookies/device storage and
support/data/account-deletion request pages, linked before sign-in and from
Account -> Privacy & data. Requests open the user's email app as a draft; no
message is sent by this code. Profile identity/roles stay company-managed.

The app currently includes no advertising/analytics integration. The web notice
is informational: Got it dismisses it, Details opens the storage policy. There
is no invented optional-tracking consent or preselected marketing permission.
Strictly necessary sign-in and user-requested preference storage remain enabled.

The company named on these pages comes from four settings in the Expo
environment, so the real details are not stored in this repository:
EXPO_PUBLIC_LEGAL_COMPANY, EXPO_PUBLIC_LEGAL_ADDRESS, EXPO_PUBLIC_PRIVACY_EMAIL and
EXPO_PUBLIC_LEGAL_VAT. Use the details published on the company's official website.
Publishing stops if one is missing; local and demo copies show placeholders.

## Company review before publication

The supplied text is a draft reflecting the source code and inspected project
region. Confirm its operational statements and legal bases, especially employee
and sick-leave data, authorized recipients, the real retention schedule,
account-deletion handling, processor contracts, hosting and international data
transfers. No automatic report/photo retention purge has been added. Account
deletion does not by itself erase all company records. Make a real process for
rights requests, support, corrections and deletion, and keep the notice current.
A page or banner alone does not establish legal or store compliance.

If analytics, advertising or other optional trackers are added later, keep them
disabled until the required consent and withdrawal controls exist. Do not reuse
the necessary-storage dismissal as that consent. This app's notice differs
from the marketing website's separate Iubenda policies and embedded services.

## Account rollout

No new SQL is required for these account/settings/theme features. Configure
Supabase Auth redirect URLs and email delivery using SUPABASE_SETUP.md. For web,
serve the single-page app with route fallback so direct /recover-password and
public policy URLs open correctly. Expo's local development server handles this;
verify your published host too. Keep the configured native scheme and rebuild
custom clients/installations for the included expo-system-ui package.

Test with a disposable administrator and worker: wrong current password, valid
change, secure-change nonce when enabled, recovery in the requesting browser,
expired/cross-device recovery, sign-out on one/all devices, offline errors and
continued report access under existing roles. Never use a privileged server key
in the client. This implementation does not expand data permissions or allow
workers to edit their own authorization fields.

## References used

- Company details: the company's official website
- GDPR information requirements: https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng
- EDPB rights guidance: https://www.edpb.europa.eu/sme/be-compliant/respect-individuals-rights_en
- Italian cookie guidance: https://www.garanteprivacy.it/home/docweb/-/docweb-display/docweb/9677876
- Supabase password update: https://supabase.com/docs/reference/javascript/auth-updateuser
- Supabase recovery: https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail
- Expo appearance: https://docs.expo.dev/develop/user-interface/color-themes/
