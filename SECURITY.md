# Security

## Reporting a vulnerability

Please don’t open a public issue. Report it privately instead: on this repository’s **Security** tab, click **Report a vulnerability**.

## Non-negotiable design rules

1. A user never chooses their own role at login.
2. The database is the authority for permissions.
3. Row Level Security stays enabled on every business-data table.
4. The Supabase service-role secret must never be placed in the mobile app.
5. Workers cannot directly change warehouse stock.
6. Worker material use is attached to a daily report.
7. An authorized admin/supervisor approves the report.
8. Approval writes inventory movements in a database transaction.
9. Approved reports cannot be silently edited by workers.
10. Important actions are recorded in the audit log.

## Why the public Supabase key can exist in the app

The publishable/anon client key identifies the Supabase project; it is not an administrator password.
Security comes from authenticated users plus PostgreSQL Row Level Security.

The service-role key is different: it bypasses RLS and must only exist in trusted server-side code.

## Production checklist

Before real company use:

- Enable MFA for owner/admin accounts.
- Configure Supabase database backups and Point-in-Time Recovery appropriate to the business plan.
- Add protected employee-invite Edge Function.
- Add private Storage policies for report photos.
- Add Sentry or equivalent crash/error monitoring.
- Add rate limiting to privileged server functions.
- Test all RLS policies using worker, supervisor and admin accounts.
- Add account deactivation process for former employees.
- Add device/session revocation procedures.
- Review GDPR/privacy obligations for employee and job-site data.
- Do not enable continuous employee location tracking unless there is a clear lawful business need and appropriate legal/privacy review.
