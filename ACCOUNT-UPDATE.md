# Account update — current complete source

Updated 16 November 2026. Account access is in the desktop sidebar footer and
the rightmost mobile category. Profile identity/roles stay company-managed.
Settings offers language and worker reminders. The discarded appearance
selector and top-right theme icon are removed; the app uses the user's single
light grey/slate glass palette.

## Included account features

- Company profile details and existing administrator activity-log access.
- Current-password verification and new-password confirmation.
- Email reauthentication-code step if Supabase requires it.
- Forgotten-password recovery using Supabase PKCE.
- Local/global sign-out with in-app confirmation and error feedback.
- Privacy, terms, cookie/storage and support/data/account-request pages.

Password verification uses a nonpersistent isolated Supabase client and checks
the account identity before/after verification. The main session is preserved.
The temporary verification session is closed. Other-session revocation failure
is reported separately from a successful password change. Workers receive no
new ability to edit authorization fields. No live backend mutation was made.

## Validation and rollout

TypeScript and 63 tests passed, including wrong-password rejection, identity
mismatch, session changes during verification, cleanup, nonce errors and partial
sign-out failure. Web/iOS/Android bundles exported with demo mode disabled.
Browser QA used demo accounts. The current palette settings/security screens
fit at 320 CSS pixels; wider dashboard and short-landscape form checks passed.
See THEME-REVIEW.md and ops/slate-layout-checks.json.

A real password was not changed, a recovery email was not sent and real company
sessions were not revoked. Configure allowed recovery URLs and email delivery
using READ-ME-FIRST.txt, then test disposable accounts. Physical-device testing
and signed installs remain pending. No new SQL is needed for this update.
