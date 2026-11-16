Current visual update — 16 November 2026: the app uses the user-selected
single light-grey/slate glass palette. Theme switching and palette choices
are removed, and the top-right icon space is empty. Account/security/privacy
features and previous fixes remain. THEME-REVIEW.md records the current checks;
earlier appearance follow-ups below describe superseded versions.

# Otti Impianti release review

Reviewed on 15 November 2026. The approved function-permission fix is live. The rest of this source update still requires installation and live verification.

## Completed checks

| Area | Result |
| --- | --- |
| Dependency audit before updates | 15 findings, including 1 critical, 7 high, 6 moderate and 1 low |
| Dependency audit after updates | 0 known findings across the installed tree |
| Fresh dependency installation | Passed with the included lockfile |
| TypeScript | Passed |
| Application and security tests | 47 passed |
| Expo web bundle | Export passed |
| Android and iOS bundles | Both exports passed |
| Expo native fingerprint | Completed for iOS and Android |
| Browser review | Desktop glass dashboard plus phone-width layouts, report switching, forms, dialogs and photo controls checked with sample data. See MOBILE-REVIEW.md for scope. |
| Live Supabase metadata | Inspected. RLS, Storage, views, policies, function grants and deployed functions checked. Auth/real-phone workflow testing pending. |
| Approved live permission fix | Applied as migration 20261115180907. Anonymous access to all 21 public SECURITY DEFINER functions removed. Existing signed-in application and service-role permissions preserved. |

## Changes and evidence

| Finding | Resolution in this update | Verification |
| --- | --- | --- |
| Vulnerable dependencies | Compatible Expo 57 patches and transitive fixes. URL decoder updated to upstream 0.5.1 with a CommonJS export adaptation. Expo fingerprint uses patched Minimatch. | Zero npm audit findings. URL round trips, malformed decoding, Xcode, ngrok and fingerprint checks passed. |
| Anonymous callers could execute internal SECURITY DEFINER functions through direct Supabase grants | Approved permission block applied live. Migration 019 includes the same repeatable fix for other installations. PUBLIC and anon execution are revoked from privileged functions; authenticated execution is revoked only from trigger-only functions. | Live grants: 21 anonymous functions before, zero after. All existing signed-in application and service-role permissions preserved. Security Advisor confirms no anonymous-function warnings. Local regression tests also pass. |
| Public signup could create an active worker | Profile creation defaults to inactive. The trusted Create Worker function activates invited profiles. | Forged signup role/active metadata cannot gain a role or inventory access. |
| Disabled accounts could retain some access with an existing JWT | Restrictive active-account policies cover company tables and report-photo storage. Role checks include deletion and first-login requirements. | Reports, photos and inventory access are denied after deactivation with the same token subject. |
| Attached evidence could be deleted through Storage | Workers can clean up unregistered uploads. Management controls removal of registered evidence. Worker photo access also follows report ownership. | A worker can remove an unregistered upload and cannot delete an attached approved-report photo. |
| First-login password flag could be cleared directly | An Auth password-update trigger clears the requirement after a nonempty password hash changes. The completion RPC verifies this. Deep routes enforce password change. | RPC calls before a password update fail. Simulated Auth password updates succeed. Hosted Auth integration remains pending. |
| Native tokens persisted in SQLite | SecureStore holds bounded Unicode-safe chunks. Legacy sessions migrate after a complete protected write. | Migration, Unicode, interruption and concurrent-write/removal tests passed. |
| Profile validation could leave a stale UI user | Failed validation clears the user and local session. Deferred loading avoids Supabase calls inside the Auth callback lock. | TypeScript and bundle checks. Real sign-in and token-refresh tests remain pending. |
| Server keys could appear in another public environment variable | Release checks examine every EXPO_PUBLIC variable for privileged keys and sensitive names. | Tests reject server credentials without printing them. |
| Photo links lasted one hour | New signed photo URLs expire after five minutes. | Source check. Already issued links retain their original expiry. |
| Work-entry IDs used Math.random | Expo Crypto UUIDs identify new work entries. | TypeScript and native/web exports. |

The source review also checked custom script/HTML sinks, key handling, report ownership, approvals, optimistic revisions, inventory reconciliation and deletion retries. Production credentials and company records are excluded from this package.

## Dependency notes

Expo stays on SDK 57, with Expo 57.0.33 and Expo Router 57.0.31.

The decoder archive contains upstream decode-uri-component 0.5.1 with its export converted to CommonJS for query-string 7. The implementation matches upstream. Its license and provenance are included.

Server functions pin the same Supabase SDK 2.116.0 tested in the application dependency tree. Their administrator checks include first-login password status.

The two dependency checks that failed in the earlier reused environment pass with this fresh installation.

## Live checks required before launch

1. Verify the correct project and compare deployed migrations/functions with the package. Run ops/security-check.sql and Supabase Security Advisor. Confirm RLS on company tables, a private photo bucket, size/type limits and expected RPC grants.
2. Inspect Auth settings. Disable public signup for this internal app, verify rate limits and password policy, and confirm owner recovery and MFA. The database trigger also blocks uninvited activation.
3. Test separate administrator and worker sessions. Create a worker, change its temporary password, submit photos and verify a second worker cannot access the report. Test a disabled account with its preexisting session.
4. Test the real Auth password trigger, deletion retries and email reuse with a disposable account. SQL tests simulate Auth table updates.
5. Test signed Android and iOS builds on real devices, including SecureStore migration, background/foreground refresh, gallery/camera, reduced motion and navigation after saving.
6. Confirm HTTPS, review production security headers and verify the privacy, support and account-request pages load.
7. Activate database and photo backups, alert on failures and demonstrate a restore. The backup runner still needs live configuration.
8. Verify company ownership and billing. Retain rollback access and a previous working build.

## Confirmed legacy endpoint issue

The legacy submit_daily_report function was executable by anon and checks ownership
using a comparison with auth.uid(). A missing user ID produces SQL NULL, so that
condition fails to reject an unsigned-in caller who knows a report ID. A local
regression test reproduces the status change and confirms that removing anonymous
execution blocks it. This permission fix is now applied to the live project.

After explicit user approval, migration 20261115180907,
remove_anonymous_internal_function_access, applied the tested permission block.
Live metadata verifies zero anonymously executable public definer functions,
unchanged authenticated permissions on all normal application functions, unchanged
service-role permissions, and no direct authenticated execution of trigger-only
functions. The anonymous-function Security Advisor warning is cleared.

## Live Supabase observations

The Otti Impianti project is ACTIVE_HEALTHY on PostgreSQL 17.11.0.003.

- All nine company tables have RLS enabled.
- The report-photos bucket is private, restricted to JPEG/PNG/WebP, with a 10 MB size limit.
- The inventory_balance view has security_invoker enabled.
- The backend has the work-entry schema through migration 017 plus the approved function-permission fix. Account-deletion columns and the remaining migration 019 policies are absent.
- create-worker version 2 is deployed. delete-worker is absent.
- The refreshed security advisor reports zero anonymous SECURITY DEFINER function permissions, 17 signed-in SECURITY DEFINER permissions and disabled leaked-password protection. Signed-in findings include intentional guarded application RPCs, which need their ownership and role checks. Two trigger-only signed-in grants were removed by the approved fix.
- Earlier explicit anon grants survived scripts that revoked PUBLIC alone. The approved live fix revoked both. The revised 019 migration includes the same fix and a regression test reproduces those default grants.
- Health advisor returned no findings. The performance advisor reports foreign-key indexes and policy evaluation improvements. Those are recorded as performance work.
- The only live change was the approved function-permission migration. No application deployment, user change or report change was made.

Enable leaked-password protection in Supabase Auth if available on the selected plan. Apply the remaining tested migrations and updated functions as a coordinated rollout, then rerun the security advisor and end-to-end tests.

Remediation references

- [Anonymous function permissions](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable)
- [Signed-in function permissions](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable)
- [Leaked-password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)

The dependency report covers published advisories available at scan time. Source tests cover the recorded cases. Infrastructure, future disclosures, real devices and adversarial penetration testing require further verification.

## Reference styling

The supplied video was viewed in the browser. Its teal translucent shell, slim sidebar, light glass cards and short category transitions guided the redesign. A local gradient backdrop replaces the video's room backdrop. Business figures and charts use Otti report data. Preview builds label their demo data.

## Official references

- [Decoder advisory](https://github.com/advisories/GHSA-qr28-fpjm-wq7f)
- [Zod advisory reviewed during the update](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)
- [Supabase Auth deletion implementation](https://github.com/supabase/auth/blob/master/internal/api/admin.go)
- [Supabase user deletion](https://supabase.com/docs/reference/javascript/auth-admin-deleteuser)

## Mobile layout update

The mobile changes add no dependencies and make no database or live application deployment changes. TypeScript, 47 existing tests and web/iOS/Android bundle exports pass after the update. MOBILE-REVIEW.md separates responsive browser evidence and source review from the physical-device checks still needed before launch. Supabase observations above describe the earlier live audit snapshot; later manual backend changes have not been rechecked in this mobile review.

## Navy and cream follow-up

The current source uses the navy/cream glass theme and retains these security
changes. No live backend audit or mutation was performed for the theme update.
The dated observations above remain historical. THEME-REVIEW.md records the
latest bundle, responsive-layout and dependency checks.

## Accounts and paired themes follow-up — 16 November 2026

The current source includes account settings, password change/recovery, paired
light/dark themes and public legal pages. See ACCOUNT-UPDATE.md and
LEGAL-AND-ACCOUNT-SETUP.md for the new scope and setup. Earlier backend audit
observations remain historical. No live schema/Auth/account mutation was made
for this update. Physical-device and real Auth-flow testing remain pending.
